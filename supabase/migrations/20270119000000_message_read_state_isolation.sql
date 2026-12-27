-- Briefly AI — constrain message_read_state to the user's own rows and valid project/message pairs
--
-- Previously the insert/update policies only checked user_id = auth.uid(), which let
-- a signed-in user create read-state rows for projects and messages they cannot
-- access. Tighten them so the project and message must belong together and the
-- user must have access to that project.

drop policy if exists "message read state select own" on public.message_read_state;
drop policy if exists "message read state insert own" on public.message_read_state;
drop policy if exists "message read state update own" on public.message_read_state;

create policy "message read state select own"
on public.message_read_state for select
to authenticated
using (user_id = (select auth.uid()));

create policy "message read state insert own"
on public.message_read_state for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.project_messages pm
    where pm.id = message_read_state.message_id
      and pm.project_id = message_read_state.project_id
  )
  and (
    public.is_admin()
    or exists (
      select 1 from public.project_members m
      where m.project_id = message_read_state.project_id
        and m.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.projects p
      where p.id = message_read_state.project_id
        and (
          p.user_id = (select auth.uid())
          or p.assigned_developer_id = (select auth.uid())
        )
    )
  )
);

create policy "message read state update own"
on public.message_read_state for update
to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.project_messages pm
    where pm.id = message_read_state.message_id
      and pm.project_id = message_read_state.project_id
  )
  and (
    public.is_admin()
    or exists (
      select 1 from public.project_members m
      where m.project_id = message_read_state.project_id
        and m.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.projects p
      where p.id = message_read_state.project_id
        and (
          p.user_id = (select auth.uid())
          or p.assigned_developer_id = (select auth.uid())
        )
    )
  )
);
