-- Briefly AI — admin project visibility fix.
-- Run after 20261219000001_security_corrections.sql.
--
-- The previous migration allowed admins to UPDATE non-handover projects for
-- assignment, but the SELECT policy still hid those projects from admins.
-- PostgreSQL UPDATE requires rows to be visible through a SELECT policy, so
-- the admin assignment update matched zero rows. This policy lets admins
-- read all projects. It does not grant clients or developers any new access.

drop policy if exists "projects select admin" on public.projects;

create policy "projects select admin" on public.projects
for select to authenticated
using ((select public.is_admin()));
