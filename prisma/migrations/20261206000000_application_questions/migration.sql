-- =====================================================================
-- Customizable application forms (requested 2026-12-06)
--
-- Each scholarship gets its own application questions (application_questions),
-- managed by the administrators who can manage that scholarship
-- (public.can_manage_scholarship, the same rule as scholarship requirements).
--
-- Existing scholarships receive the four questions the form used until now
-- (reason, monthly family income, number of siblings, achievements), so the
-- student form is unchanged until an administrator edits it.
--
-- Submitted applications are NOT touched: each new application stores a copy
-- of the questions together with the answers (encrypted, form_data_encrypted).
--
-- Additive only. The legacy tables authorized_emails / verification_codes are
-- deliberately NOT dropped.
-- =====================================================================

-- ---------- Table (also in prisma/schema.prisma) ----------
CREATE TYPE "question_type" AS ENUM ('short_text', 'long_text', 'number', 'date', 'dropdown', 'multiple_choice', 'checkboxes', 'file');

CREATE TABLE "application_questions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "scholarship_id" UUID NOT NULL,
    "type" "question_type" NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "choices" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "min_value" DOUBLE PRECISION,
    "max_value" DOUBLE PRECISION,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_questions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "application_questions_scholarship_id_sort_order_idx" ON "application_questions"("scholarship_id", "sort_order");

ALTER TABLE "application_questions" ADD CONSTRAINT "application_questions_scholarship_id_fkey" FOREIGN KEY ("scholarship_id") REFERENCES "scholarships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------- CHECK constraints ----------
alter table public.application_questions
  add constraint application_questions_label_check check (char_length(btrim(label)) between 1 and 300),
  add constraint application_questions_description_check check (char_length(description) <= 2000),
  add constraint application_questions_choices_check check (
    case when type in ('dropdown', 'multiple_choice', 'checkboxes')
         then coalesce(cardinality(choices), 0) between 1 and 50
         else coalesce(cardinality(choices), 0) = 0 end),
  add constraint application_questions_range_check check (
    (type = 'number' or (min_value is null and max_value is null))
    and (min_value is null or max_value is null or min_value <= max_value));

-- ---------- The questions every scholarship used until now ----------
-- Runs BEFORE the activity trigger exists, so this setup is not logged as admin activity.
insert into public.application_questions (scholarship_id, type, label, is_required, min_value, max_value, sort_order)
select s.id, q.type::public.question_type, q.label, q.is_required, q.min_value, q.max_value, q.sort_order
  from public.scholarships s
 cross join (values
   ('long_text', 'Why are you applying for this scholarship?', true,  null::double precision, null::double precision, 1),
   ('number',    'Monthly family income (₱)',                  true,  0,        10000000, 2),
   ('number',    'Number of siblings',                         false, 0,        30,       3),
   ('long_text', 'Achievements, awards or memberships',        false, null,     null,     4)
 ) as q(type, label, is_required, min_value, max_value, sort_order);

drop trigger if exists touch_application_questions on public.application_questions;
create trigger touch_application_questions
  before update on public.application_questions
  for each row execute function public.touch_updated_at();

-- ---------- Privileges + RLS ----------
revoke all on public.application_questions from public, anon, authenticated;
grant select, insert, delete on public.application_questions to authenticated;
-- A question can never be moved to another scholarship.
grant update (type, label, description, choices, is_required, min_value, max_value, sort_order)
  on public.application_questions to authenticated;

alter table public.application_questions enable row level security;

-- Visible whenever the scholarship itself is visible (students need them to fill in the form).
create policy "questions_select" on public.application_questions for select to authenticated
  using (exists (select 1 from public.scholarships s where s.id = scholarship_id));

-- Only administrators who can manage the scholarship (never students).
create policy "questions_insert" on public.application_questions for insert to authenticated
  with check (public.can_manage_scholarship(scholarship_id));

create policy "questions_update" on public.application_questions for update to authenticated
  using (public.can_manage_scholarship(scholarship_id))
  with check (public.can_manage_scholarship(scholarship_id));

create policy "questions_delete" on public.application_questions for delete to authenticated
  using (public.can_manage_scholarship(scholarship_id));

-- ---------- Scholarship Activity Log ----------
-- field = 'question'; order-only changes are not logged.
create or replace function public.audit_question_change()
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
    perform public.log_scholarship_activity(old.scholarship_id, s_name, 'question_removed', 'question',
      jsonb_build_object('label', old.label, 'type', old.type, 'description', old.description, 'choices', old.choices,
                         'is_required', old.is_required, 'min_value', old.min_value, 'max_value', old.max_value), null);
    return null;
  end if;

  select s.name into s_name from public.scholarships s where s.id = new.scholarship_id;
  n := jsonb_build_object('label', new.label, 'type', new.type, 'description', new.description, 'choices', new.choices,
                          'is_required', new.is_required, 'min_value', new.min_value, 'max_value', new.max_value);

  if tg_op = 'INSERT' then
    perform public.log_scholarship_activity(new.scholarship_id, s_name, 'question_added', 'question', null, n);
  else
    o := jsonb_build_object('label', old.label, 'type', old.type, 'description', old.description, 'choices', old.choices,
                            'is_required', old.is_required, 'min_value', old.min_value, 'max_value', old.max_value);
    if o is distinct from n then
      perform public.log_scholarship_activity(new.scholarship_id, s_name, 'question_updated', 'question', o, n);
    end if;
  end if;
  return null;
end $$;

drop trigger if exists audit_question_change on public.application_questions;
create trigger audit_question_change
  after insert or update or delete on public.application_questions
  for each row execute function public.audit_question_change();

revoke execute on function public.audit_question_change() from public, anon, authenticated;
