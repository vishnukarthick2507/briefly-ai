-- Briefly AI — message RLS policies migration
-- Run after 20270115000000_project_messages.sql

-- ---------------------------------------------------------------------------
-- 1. project_messages RLS: clients can only see/send to their own project
-- ---------------------------------------------------------------------------

drop policy if exists "project messages select own" on public.project_messages;
drop policy if exists "project messages insert own" on public.project_messages;
drop policy if exists "project messages update own" on public.project_messages;

create policy "project messages select own"
on public.project_messages for select
to authenticated
using (
  -- Clients can read messages in their own project
  exists (
    select 1 from public.project_members pm
    where pm.project_id = project_id
    and pm.user_id = auth.uid()
    and pm.role = 'client'
  )
  or
  -- Admins/developers in the project can read all messages
  exists (
    select 1 from public.project_members pm
    where pm.project_id = project_id
    and pm.user_id = auth.uid()
    and pm.role in ('admin', 'developer')
  )
);

create policy "project messages insert own"
on public.project_messages for insert
to authenticated
with check (
  -- Clients can only insert into their own project
  exists (
    select 1 from public.project_members pm
    where pm.project_id = project_id
    and pm.user_id = auth.uid()
    and pm.role = 'client'
  )
  or
  -- Admins can insert into authorized projects
  exists (
    select 1 from public.project_members pm
    where pm.project_id = project_id
    and pm.user_id = auth.uid()
    and pm.role = 'admin'
  )
  or
  -- Developers can only insert into their assigned projects
  exists (
    select 1 from public.projects p
    where p.id = project_id
    and p.assigned_developer_id = auth.uid()
  )
);

create policy "project messages update own"
on public.project_messages for update
to authenticated
using (
  -- Only the sender can update their own message
  sender_id = auth.uid()
)
with check (
  sender_id = auth.uid()
);

-- ---------------------------------------------------------------------------
-- 2. internal_team_messages RLS: only admins and assigned developers
-- ---------------------------------------------------------------------------

drop policy if exists "internal team messages select" on public.internal_team_messages;
drop policy if exists "internal team messages insert" on public.internal_team_messages;

create policy "internal team messages select"
on public.internal_team_messages for select
to authenticated
using (
  -- Only admins and assigned developers can read internal messages
  exists (
    select 1 from public.project_members pm
    where pm.project_id = project_id
    and pm.user_id = auth.uid()
    and pm.role in ('admin', 'developer')
  )
);

create policy "internal team messages insert"
on public.internal_team_messages for insert
to authenticated
with check (
  -- Only admins and assigned developers can send internal messages
  exists (
    select 1 from public.project_members pm
    where pm.project_id = project_id
    and pm.user_id = auth.uid()
    and pm.role in ('admin', 'developer')
  )
);

-- ---------------------------------------------------------------------------
-- 3. message_read_state RLS: users can only read their own read state
-- ---------------------------------------------------------------------------

drop policy if exists "message read state select own" on public.message_read_state;
drop policy if exists "message read state insert own" on public.message_read_state;

create policy "message read state select own"
on public.message_read_state for select
to authenticated
using (user_id = auth.uid());

create policy "message read state insert own"
on public.message_read_state for insert
to authenticated
with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. Ensure RLS is enabled on all new tables
-- ---------------------------------------------------------------------------

alter table public.project_messages enable row level security;
alter table public.internal_team_messages enable row level security;
alter table public.message_read_state enable row level security;