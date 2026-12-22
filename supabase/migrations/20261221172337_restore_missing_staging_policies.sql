-- Restore admin-only access to AI execution records.
drop policy if exists "ai executions read admin"
  on public.ai_executions;

create policy "ai executions read admin"
  on public.ai_executions
  for select
  to authenticated
  using ((select public.is_admin()));

-- Restore project-member access to requirement revisions.
drop policy if exists "requirement revisions read"
  on public.requirement_revisions;

create policy "requirement revisions read"
  on public.requirement_revisions
  for select
  to authenticated
  using ((select public.has_project_access(project_id)));

-- Restore editor-only insertion of requirement revisions.
drop policy if exists "requirement revisions insert editor"
  on public.requirement_revisions;

create policy "requirement revisions insert editor"
  on public.requirement_revisions
  for insert
  to authenticated
  with check ((select public.can_edit_project(project_id)));