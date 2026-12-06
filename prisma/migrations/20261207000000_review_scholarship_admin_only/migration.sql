-- =====================================================================
-- Approve / reject: Scholarship Admins only (requested 2026-12-07)
--
-- The General Admin (super_admin) can still VIEW every application
-- (applications_select is unchanged) but can no longer change its status or
-- review notes, also not through direct API requests. Scholarship Admins
-- (role 'admin') keep reviewing the applications of their assigned
-- scholarships exactly as before.
--
-- The role comes from public.app_role(), i.e. the logged-in user's row in
-- public.profiles, never from anything the client sends.
-- Policy change only: no application, status, note or record is modified.
-- =====================================================================

drop policy if exists "applications_update" on public.applications;
create policy "applications_update" on public.applications for update to authenticated
  using (public.app_role() = 'admin' and public.can_manage_scholarship(scholarship_id))
  with check (public.app_role() = 'admin' and public.can_manage_scholarship(scholarship_id));
