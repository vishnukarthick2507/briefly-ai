-- Briefly AI — notifications table
-- Run after 20270115000001_message_rls_policies.sql

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  type text not null check (type in (
    'client_message',
    'admin_message',
    'developer_message',
    'internal_message',
    'project_accepted',
    'developer_assigned',
    'new_project'
  )),
  title text not null,
  detail text not null,
  metadata jsonb default '{}'::jsonb,
  read boolean default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient on public.notifications(recipient_id, read, created_at desc);
create index if not exists idx_notifications_project on public.notifications(project_id, created_at desc);

-- RLS policies

alter table public.notifications enable row level security;

create policy "users view own notifications"
on public.notifications for select
to authenticated
using (recipient_id = (select auth.uid()));

create policy "admins view all notifications"
on public.notifications for select
to authenticated
using (
  exists (
    select 1 from public.project_members pm
    where pm.project_id = project_id
    and pm.user_id = auth.uid()
    and pm.role = 'admin'
  )
);

create policy "admins insert notifications"
on public.notifications for insert
to authenticated
with check (
  exists (
    select 1 from public.project_members pm
    where pm.project_id = project_id
    and pm.user_id = auth.uid()
    and pm.role = 'admin'
  )
);