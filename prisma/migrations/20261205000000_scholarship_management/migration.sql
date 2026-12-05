-- =====================================================================
-- Scholarship management (requested 2026-12-05)
--   1. Status + opening date      scholarships.status_mode, scholarships.opens_on
--   2. Requirements per scholarship  scholarship_requirements (copied from the
--      eligibility / required_documents arrays, which are kept untouched as a backup)
--   3. Scholarship Activity Log   scholarship_activity_log, written ONLY by triggers,
--      readable only by the General Admin (role super_admin), never changeable
--   4. Applications are accepted only while a scholarship is open
--
-- Additive: no existing row, column, account or table is removed. The legacy
-- tables authorized_emails / verification_codes are deliberately NOT dropped
-- (a plain `prisma migrate diff` would drop them; see *_lock_account_setup_status).
-- =====================================================================

-- ---------- Tables (also in prisma/schema.prisma) ----------
CREATE TYPE "scholarship_status_mode" AS ENUM ('auto', 'open', 'upcoming', 'closed', 'unavailable');
CREATE TYPE "requirement_kind" AS ENUM ('eligibility', 'document');

ALTER TABLE "scholarships" ADD COLUMN "opens_on" DATE,
ADD COLUMN "status_mode" "scholarship_status_mode" NOT NULL DEFAULT 'auto';

CREATE TABLE "scholarship_requirements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "scholarship_id" UUID NOT NULL,
    "kind" "requirement_kind" NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scholarship_requirements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "scholarship_activity_log" (
    "id" BIGSERIAL NOT NULL,
    "scholarship_id" UUID,
    "scholarship_name" TEXT NOT NULL,
    "actor_id" UUID,
    "actor_name" TEXT NOT NULL,
    "actor_email" TEXT,
    "action" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "old_value" JSONB,
    "new_value" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scholarship_activity_log_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "scholarship_requirements_scholarship_id_kind_sort_order_idx" ON "scholarship_requirements"("scholarship_id", "kind", "sort_order");
CREATE INDEX "scholarship_activity_log_scholarship_id_created_at_idx" ON "scholarship_activity_log"("scholarship_id", "created_at" DESC);
CREATE INDEX "scholarship_activity_log_created_at_idx" ON "scholarship_activity_log"("created_at" DESC);

ALTER TABLE "scholarship_requirements" ADD CONSTRAINT "scholarship_requirements_scholarship_id_fkey" FOREIGN KEY ("scholarship_id") REFERENCES "scholarships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------- CHECK constraints ----------
alter table public.scholarships
  add constraint scholarships_dates_check check (opens_on is null or deadline is null or opens_on <= deadline);

alter table public.scholarship_requirements
  add constraint scholarship_requirements_title_check check (char_length(btrim(title)) between 1 and 300),
  add constraint scholarship_requirements_details_check check (char_length(details) <= 2000);

-- ---------- Copy the existing lists (same text and order; every item stays required) ----------
-- Runs BEFORE the activity triggers exist, so the copy is not logged as admin activity.
insert into public.scholarship_requirements (scholarship_id, kind, title, is_required, sort_order)
select s.id, 'eligibility', btrim(e.item), true, e.ord
  from public.scholarships s, unnest(s.eligibility) with ordinality as e(item, ord)
 where btrim(e.item) <> '';

insert into public.scholarship_requirements (scholarship_id, kind, title, is_required, sort_order)
select s.id, 'document', btrim(d.item), true, d.ord
  from public.scholarships s, unnest(s.required_documents) with ordinality as d(item, ord)
 where btrim(d.item) <> '';

drop trigger if exists touch_scholarship_requirements on public.scholarship_requirements;
create trigger touch_scholarship_requirements
  before update on public.scholarship_requirements
  for each row execute function public.touch_updated_at();

-- ---------- Status ----------
-- Effective status shown to students. Dates are compared in Philippine time (lib/scholarship-status.js
-- implements the same rule for display). Manual settings, including 'unavailable', always win.
create or replace function public.scholarship_status(mode public.scholarship_status_mode, opens_on date, deadline date)
returns text language sql stable set search_path = '' as $$
  select case
    when mode <> 'auto' then mode::text
    when opens_on is not null and (now() at time zone 'Asia/Manila')::date < opens_on then 'upcoming'
    when deadline is not null and (now() at time zone 'Asia/Manila')::date > deadline then 'closed'
    else 'open'
  end
$$;

create or replace function public.scholarship_accepts_applications(target_scholarship uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.scholarships s
     where s.id = target_scholarship
       and s.is_active
       and public.scholarship_status(s.status_mode, s.opens_on, s.deadline) = 'open')
$$;

-- Students can apply only while the scholarship is listed AND open.
drop policy if exists "applications_insert" on public.applications;
create policy "applications_insert" on public.applications for insert to authenticated
  with check (
    student_id = auth.uid()
    and public.app_role() = 'student'
    and status = 'pending'
    and reviewed_by is null
    and public.scholarship_accepts_applications(scholarship_id)
  );

-- ---------- Requirements: privileges + RLS ----------
-- Supabase's default privileges grant ALL on new tables; start from nothing.
revoke all on public.scholarship_requirements from public, anon, authenticated;
grant select, insert, delete on public.scholarship_requirements to authenticated;
-- A requirement can never be moved to another scholarship or change kind.
grant update (title, details, is_required, sort_order) on public.scholarship_requirements to authenticated;

alter table public.scholarship_requirements enable row level security;

-- Visible whenever the scholarship itself is visible to the user (scholarships RLS applies in the subquery).
create policy "requirements_select" on public.scholarship_requirements for select to authenticated
  using (exists (select 1 from public.scholarships s where s.id = scholarship_id));

create policy "requirements_insert" on public.scholarship_requirements for insert to authenticated
  with check (public.can_manage_scholarship(scholarship_id));

create policy "requirements_update" on public.scholarship_requirements for update to authenticated
  using (public.can_manage_scholarship(scholarship_id))
  with check (public.can_manage_scholarship(scholarship_id));

create policy "requirements_delete" on public.scholarship_requirements for delete to authenticated
  using (public.can_manage_scholarship(scholarship_id));

-- ---------- Activity log ----------
-- Writes one record. Who did it comes from the session (auth.uid()), never from the app.
create or replace function public.log_scholarship_activity(
  p_scholarship_id uuid, p_scholarship_name text, p_action text, p_field text, p_old jsonb, p_new jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  actor_uid uuid := auth.uid();
  actor_full_name text;
  actor_mail text;
begin
  if actor_uid is not null then
    select p.full_name, p.email into actor_full_name, actor_mail from public.profiles p where p.id = actor_uid;
  end if;

  insert into public.scholarship_activity_log
    (scholarship_id, scholarship_name, actor_id, actor_name, actor_email, action, field, old_value, new_value)
  values (
    p_scholarship_id,
    coalesce(p_scholarship_name, '(unknown scholarship)'),
    actor_uid,
    coalesce(nullif(btrim(actor_full_name), ''), actor_mail,
             case when actor_uid is null then 'System (database)' else 'Unknown account' end),
    actor_mail,
    p_action, p_field, p_old, p_new);
end $$;

-- Scholarship changes: one record per changed field.
create or replace function public.audit_scholarship_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  tracked constant text[] := array[
    'name', 'category', 'summary', 'benefits', 'application_process',
    'opens_on', 'deadline', 'status_mode', 'is_active'];
  col text;
  o jsonb;
  n jsonb;
begin
  if tg_op = 'INSERT' then
    n := to_jsonb(new);
    perform public.log_scholarship_activity(new.id, new.name, 'created', 'scholarship', null,
      (select jsonb_object_agg(k, n -> k) from unnest(tracked) as k));
  elsif tg_op = 'DELETE' then
    o := to_jsonb(old);
    perform public.log_scholarship_activity(old.id, old.name, 'deleted', 'scholarship',
      (select jsonb_object_agg(k, o -> k) from unnest(tracked) as k), null);
  else
    o := to_jsonb(old);
    n := to_jsonb(new);
    foreach col in array tracked loop
      if (o -> col) is distinct from (n -> col) then
        perform public.log_scholarship_activity(new.id, new.name, 'updated', col, o -> col, n -> col);
      end if;
    end loop;
  end if;
  return null;
end $$;

drop trigger if exists audit_scholarship_change on public.scholarships;
create trigger audit_scholarship_change
  after insert or update or delete on public.scholarships
  for each row execute function public.audit_scholarship_change();

-- Requirement changes (field = 'eligibility' or 'document').
create or replace function public.audit_requirement_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s_name text;
  o jsonb;
  n jsonb;
begin
  if tg_op = 'DELETE' then
    select s.name into s_name from public.scholarships s where s.id = old.scholarship_id;
    -- Removed together with its scholarship (cascade): the scholarship's own 'deleted' record covers it.
    if not found then return null; end if;
    perform public.log_scholarship_activity(old.scholarship_id, s_name, 'requirement_removed', old.kind::text,
      jsonb_build_object('title', old.title, 'details', old.details, 'is_required', old.is_required), null);
    return null;
  end if;

  select s.name into s_name from public.scholarships s where s.id = new.scholarship_id;
  n := jsonb_build_object('title', new.title, 'details', new.details, 'is_required', new.is_required);

  if tg_op = 'INSERT' then
    perform public.log_scholarship_activity(new.scholarship_id, s_name, 'requirement_added', new.kind::text, null, n);
  else
    o := jsonb_build_object('title', old.title, 'details', old.details, 'is_required', old.is_required);
    -- Order-only changes are not logged.
    if o is distinct from n then
      perform public.log_scholarship_activity(new.scholarship_id, s_name, 'requirement_updated', new.kind::text, o, n);
    end if;
  end if;
  return null;
end $$;

drop trigger if exists audit_requirement_change on public.scholarship_requirements;
create trigger audit_requirement_change
  after insert or update or delete on public.scholarship_requirements
  for each row execute function public.audit_requirement_change();

-- Records can never be changed or deleted, by anyone, through any path that runs triggers.
create or replace function public.prevent_activity_log_change()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'Scholarship activity records cannot be changed or deleted.';
end $$;

drop trigger if exists protect_activity_log_rows on public.scholarship_activity_log;
create trigger protect_activity_log_rows
  before update or delete on public.scholarship_activity_log
  for each row execute function public.prevent_activity_log_change();

drop trigger if exists protect_activity_log_truncate on public.scholarship_activity_log;
create trigger protect_activity_log_truncate
  before truncate on public.scholarship_activity_log
  for each statement execute function public.prevent_activity_log_change();

-- Read-only for the General Admin; nobody gets write privileges through the API.
revoke all on public.scholarship_activity_log from public, anon, authenticated;
revoke all on sequence public.scholarship_activity_log_id_seq from public, anon, authenticated;
grant select on public.scholarship_activity_log to authenticated;

alter table public.scholarship_activity_log enable row level security;

create policy "activity_log_select_general_admin" on public.scholarship_activity_log for select to authenticated
  using (public.is_super_admin());

-- Trigger / internal functions are not callable through the API.
revoke execute on function public.log_scholarship_activity(uuid, text, text, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.audit_scholarship_change() from public, anon, authenticated;
revoke execute on function public.audit_requirement_change() from public, anon, authenticated;
revoke execute on function public.prevent_activity_log_change() from public, anon, authenticated;
