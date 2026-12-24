-- +goose Up
-- SQL to create project_messages and internal_team_messages tables

create table if not exists project_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  role user_role not null check (role in ('client', 'admin', 'developer')),
  content text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  constraint project_message_length check (char_length(content) <= 5000)
);

create table if not exists internal_team_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  recipient_role user_role not null check (recipient_role in ('admin', 'developer')),
  content text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  constraint internal_message_length check (char_length(content) <= 5000)
);

create table if not exists message_read_state (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  message_id uuid not null references project_messages(id) on delete cascade,
  read_at timestamp with time zone,
  unique(project_id, user_id, message_id)
);

-- Indexes for performance
create index if not exists idx_project_messages_project_id on project_messages(project_id, created_at desc);
create index if not exists idx_project_messages_sender on project_messages(sender_id);
create index if not exists idx_internal_team_messages_project_id on internal_team_messages(project_id, created_at desc);
create index if not exists idx_internal_team_messages_sender on internal_team_messages(sender_id);
create index if not exists idx_message_read_state_user on message_read_state(user_id, message_id);
create index if not exists idx_message_read_state_project on message_read_state(project_id, user_id);

-- +goose Down
-- SQL to drop tables

drop table if exists message_read_state cascade;
drop table if exists internal_team_messages cascade;
drop table if exists project_messages cascade;