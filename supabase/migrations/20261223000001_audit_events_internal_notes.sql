-- Briefly AI — security hotfix: restrict internal admin notes in audit_events.
-- Non-admin project members keep read access to legitimate client-visible
-- project activity (status changes, submissions, etc.), but events with
-- actor_role = 'admin' are readable only by admins.
drop policy if exists "audit events read" on public.audit_events;
create policy "audit events read" on public.audit_events
for select to authenticated
using (
  (select public.is_admin())
  or
  (project_id is not null 
   and (select public.has_project_access(project_id))
   and not (actor_role = 'admin'))
);