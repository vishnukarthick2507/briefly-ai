-- Briefly AI — allow a project owner to delete their own editable projects.
--
-- The previous policy only allowed deleting draft projects. Owners can already
-- edit projects while they are editable (see CONTENT_EDITABLE_STATUSES and
-- guard_project_update), so they can also delete them in those same states.
-- Submitted, accepted, in-development, completed and archived projects stay
-- protected from deletion.

drop policy if exists "projects delete draft owner" on public.projects;
drop policy if exists "projects delete editable owner" on public.projects;

create policy "projects delete editable owner" on public.projects
for delete to authenticated
using (
  (select public.project_role(id)) = 'owner'
  and status in (
    'draft',
    'clarification_required',
    'awaiting_client_review',
    'ready_for_submission',
    'developer_clarification_required',
    'rejected'
  )
);
