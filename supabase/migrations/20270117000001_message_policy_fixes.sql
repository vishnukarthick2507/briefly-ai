-- Briefly AI — correct message RLS policies from 20270115000001_message_rls_policies.sql
--
-- project_members.role only allows owner/editor/viewer. The previous policies
-- checked pm.role = 'client' / 'admin' / 'developer', which can never match.
-- As a result clients could not read or send their own messages, admins could
-- not read or send messages, and assignment/welcome messages were rejected.
-- Replace them with checks on profiles.role (is_admin), project ownership,
-- project membership and the assigned developer.

drop policy if exists "project messages select own" on public.project_messages;
drop policy if exists "project messages insert own" on public.project_messages;

create policy "project messages select own"
on public.project_messages for select
to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.project_members pm
    where pm.project_id = project_messages.project_id
      and pm.user_id = (select auth.uid())
  )
  or exists (
    select 1 from public.projects p
    where p.id = project_messages.project_id
      and (
        p.user_id = (select auth.uid())
        or p.assigned_developer_id = (select auth.uid())
      )
  )
);

create policy "project messages insert own"
on public.project_messages for insert
to authenticated
with check (
  sender_id = (select auth.uid())
  and (
    public.is_admin()
    or exists (
      select 1 from public.project_members pm
      where pm.project_id = project_messages.project_id
        and pm.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.projects p
      where p.id = project_messages.project_id
        and (
          p.user_id = (select auth.uid())
          or p.assigned_developer_id = (select auth.uid())
        )
    )
  )
);

-- ---------------------------------------------------------------------------
-- internal_team_messages: only admins and the assigned developer
-- ---------------------------------------------------------------------------

drop policy if exists "internal team messages select" on public.internal_team_messages;
drop policy if exists "internal team messages insert" on public.internal_team_messages;

create policy "internal team messages select"
on public.internal_team_messages for select
to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.projects p
    where p.id = internal_team_messages.project_id
      and p.assigned_developer_id = (select auth.uid())
  )
);

create policy "internal team messages insert"
on public.internal_team_messages for insert
to authenticated
with check (
  sender_id = (select auth.uid())
  and (
    public.is_admin()
    or exists (
      select 1 from public.projects p
      where p.id = internal_team_messages.project_id
        and p.assigned_developer_id = (select auth.uid())
    )
  )
);

-- ---------------------------------------------------------------------------
-- message_read_state: users can update (upsert) their own read state
-- ---------------------------------------------------------------------------

drop policy if exists "message read state update own" on public.message_read_state;

create policy "message read state update own"
on public.message_read_state for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
