-- Briefly AI — multi-user platform migration.
-- Non-destructive: extends the existing MVP tables and policies.
-- Run after 20261217000000_initial_schema.sql.
--
-- Roles: client (default), developer, admin (profiles.role).
-- Project members: owner | editor | viewer (project_members.role).
-- Project status workflow: draft -> analyzing -> clarification_required ->
-- awaiting_client_review -> submitted_for_review -> accepted | rejected ->
-- in_development -> completed -> archived. A developer can request
-- clarification (developer_clarification_required) and the client response
-- returns the project to submitted_for_review.

-- ---------------------------------------------------------------------------
-- 1. Extend existing tables
-- ---------------------------------------------------------------------------

alter table public.projects
  add column if not exists industry text not null default 'Other',
  add column if not exists initial_idea text not null default '',
  add column if not exists business_domain text,
  add column if not exists target_audience text,
  add column if not exists expected_outcome text,
  add column if not exists budget text,
  add column if not exists timeline text,
  add column if not exists constraints text,
  add column if not exists analysis_context jsonb,
  add column if not exists submitted_at timestamptz,
  add column if not exists submitted_brief_id uuid,
  add column if not exists submitted_brief_version integer,
  add column if not exists assigned_developer_id uuid references auth.users(id) on delete set null,
  add column if not exists assigned_at timestamptz;

-- Add a foreign key from submitted_brief_id to briefs(id) (idempotent).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'projects_submitted_brief_id_fkey'
      and conrelid = 'public.projects'::regclass
  ) then
    alter table public.projects
      add constraint projects_submitted_brief_id_fkey
      foreign key (submitted_brief_id) references public.briefs(id) on delete set null;
  end if;
end $$;

-- Backfill initial_idea from description for any existing rows.
update public.projects set initial_idea = description where initial_idea = '';

-- Drop the old inline status check before converting legacy status values.
alter table public.projects drop constraint if exists projects_status_check;

update public.projects set status = 'clarification_required' where status = 'clarification';
update public.projects set status = 'awaiting_client_review' where status = 'ready_for_brief';

alter table public.projects
  add constraint projects_status_check check (status in (
    'draft','analyzing','clarification_required','awaiting_client_review',
    'ready_for_submission','submitted_for_review','developer_clarification_required',
    'accepted','rejected','in_development','completed','archived'
  ));

alter table public.requirements
  add column if not exists code text,
  add column if not exists confidence numeric(4,3) check (confidence is null or (confidence >= 0 and confidence <= 1));

with numbered as (
  select id, row_number() over (partition by project_id order by created_at, id) as rn
  from public.requirements
  where code is null
)
update public.requirements r
set code = 'REQ-' || lpad(n.rn::text, 3, '0')
from numbered n
where n.id = r.id;

alter table public.requirements alter column code set not null;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'requirements_project_code_unique'
      and conrelid = 'public.requirements'::regclass
  ) then
    alter table public.requirements
      add constraint requirements_project_code_unique unique (project_id, code);
  end if;
end $$;

alter table public.questions
  add column if not exists answered_at timestamptz,
  add column if not exists required boolean not null default true;

alter table public.answers
  add column if not exists answered_by uuid references auth.users(id) on delete set null;

alter table public.briefs
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists generator text not null default 'orchestrator',
  add column if not exists model text;

-- ---------------------------------------------------------------------------
-- 2. New tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role text not null default 'client' check (role in ('client','developer','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','editor','viewer')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create table if not exists public.project_submissions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete cascade,
  brief_id uuid not null references public.briefs(id) on delete restrict,
  brief_version integer not null check (brief_version > 0),
  checklist jsonb not null default '{}'::jsonb,
  approval_snapshot jsonb not null default '{}'::jsonb,
  decision text check (decision in ('accepted','rejected')),
  decision_reason text,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.developer_clarification_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','responded','closed')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create table if not exists public.clarification_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.developer_clarification_requests(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  responded_by uuid not null references auth.users(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

-- Internal developer notes. Never returned by client-facing endpoints and
-- never readable by clients (no client RLS policy exists on this table).
create table if not exists public.developer_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(btrim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text,
  event_type text not null,
  title text not null,
  detail text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_executions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  stage text not null,
  provider text not null default 'gemini',
  model text,
  status text not null check (status in ('success','error','timeout','invalid_output')),
  latency_ms integer,
  prompt_tokens integer,
  output_tokens integer,
  error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.requirement_revisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  requirement_id uuid not null references public.requirements(id) on delete cascade,
  changed_by uuid references auth.users(id) on delete set null,
  change_type text not null check (change_type in ('edited','approved','rejected','reopened','updated_from_answer')),
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Indexes
-- ---------------------------------------------------------------------------

create index if not exists idx_projects_owner on public.projects(user_id);
create index if not exists idx_projects_status on public.projects(status);
create index if not exists idx_projects_assigned_developer on public.projects(assigned_developer_id);
create index if not exists idx_project_members_user on public.project_members(user_id);
create index if not exists idx_project_members_project on public.project_members(project_id);
create index if not exists idx_project_submissions_project on public.project_submissions(project_id, created_at desc);
create index if not exists idx_clarification_requests_project on public.developer_clarification_requests(project_id, created_at desc);
create index if not exists idx_clarification_responses_request on public.clarification_responses(request_id);
create index if not exists idx_developer_notes_project on public.developer_notes(project_id, created_at desc);
create index if not exists idx_audit_events_project on public.audit_events(project_id, created_at desc);
create index if not exists idx_audit_events_created on public.audit_events(created_at desc);
create index if not exists idx_ai_executions_project on public.ai_executions(project_id, created_at desc);
create index if not exists idx_requirement_revisions_requirement on public.requirement_revisions(requirement_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. Helper functions (security definer, fixed search_path)
-- ---------------------------------------------------------------------------

create or replace function public.current_app_role()
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'client');
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_developer_or_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('developer','admin'));
$$;

create or replace function public.project_role(p_project_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select role from public.project_members
  where project_id = p_project_id and user_id = auth.uid();
$$;

create or replace function public.is_project_member(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.project_members
    where project_id = p_project_id and user_id = auth.uid()
  );
$$;

create or replace function public.can_edit_project(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.project_role(p_project_id) in ('owner','editor'), false);
$$;

create or replace function public.is_handover_status(p_status text)
returns boolean
language sql immutable
as $$
  select p_status in (
    'submitted_for_review','developer_clarification_required','accepted',
    'rejected','in_development','completed','archived'
  );
$$;

-- Project access for any authenticated user: members always; developers and
-- admins only after the client has submitted the project.
create or replace function public.has_project_access(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_project_member(p_project_id)
    or (
      public.is_developer_or_admin()
      and exists (
        select 1 from public.projects p
        where p.id = p_project_id and public.is_handover_status(p.status)
      )
    );
$$;

create or replace function public.can_view_project_children(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_project_access(p_project_id);
$$;

grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_developer_or_admin() to authenticated;
grant execute on function public.project_role(uuid) to authenticated;
grant execute on function public.is_project_member(uuid) to authenticated;
grant execute on function public.can_edit_project(uuid) to authenticated;
grant execute on function public.is_handover_status(text) to authenticated;
grant execute on function public.has_project_access(uuid) to authenticated;
grant execute on function public.can_view_project_children(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Trigger functions
-- ---------------------------------------------------------------------------

-- Timestamp maintenance.
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists projects_touch_updated_at on public.projects;
create trigger projects_touch_updated_at before update on public.projects
for each row execute function public.touch_updated_at();

drop trigger if exists requirements_touch_updated_at on public.requirements;
create trigger requirements_touch_updated_at before update on public.requirements
for each row execute function public.touch_updated_at();

drop trigger if exists questions_touch_updated_at on public.questions;
create trigger questions_touch_updated_at before update on public.questions
for each row execute function public.touch_updated_at();

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
for each row execute function public.touch_updated_at();

drop trigger if exists developer_notes_touch_updated_at on public.developer_notes;
create trigger developer_notes_touch_updated_at before update on public.developer_notes
for each row execute function public.touch_updated_at();

-- Create a profile for every new auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, 'user@example.com'), '@', 1)
  );
  insert into public.profiles (id, full_name, email, role)
  values (new.id, v_name, coalesce(new.email, ''), 'client')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Backfill profiles for existing users.
insert into public.profiles (id, full_name, email, role)
select
  u.id,
  coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(u.email, 'user@example.com'), '@', 1)
  ),
  coalesce(u.email, ''),
  'client'
from auth.users u
on conflict (id) do nothing;

-- Users cannot change their own role. Role changes happen only through the
-- Supabase dashboard/SQL (where auth.uid() is null) or by an admin function.
create or replace function public.prevent_profile_role_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and new.role is distinct from old.role then
    raise exception 'FORBIDDEN_ROLE_CHANGE' using errcode = '42501';
  end if;
  if auth.uid() is not null and new.id is distinct from old.id then
    raise exception 'FORBIDDEN_ID_CHANGE' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_role_change on public.profiles;
create trigger profiles_prevent_role_change before update on public.profiles
for each row execute function public.prevent_profile_role_change();

-- Every project has exactly one owner membership, created automatically.
create or replace function public.add_project_owner_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.project_members (project_id, user_id, role, invited_by)
  values (new.id, new.user_id, 'owner', new.user_id)
  on conflict (project_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

drop trigger if exists projects_add_owner on public.projects;
create trigger projects_add_owner after insert on public.projects
for each row execute function public.add_project_owner_membership();

-- Backfill owner memberships for existing projects.
insert into public.project_members (project_id, user_id, role, invited_by)
select p.id, p.user_id, 'owner', p.user_id from public.projects p
on conflict (project_id, user_id) do update set role = 'owner';

-- Project owner cannot be reassigned by clients; members cannot be promoted to
-- owner; non-owners cannot change project content fields.
create or replace function public.guard_project_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
begin
  if v_actor is null then
    return new; -- service role / SQL migration
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'PROJECT_OWNER_IMMUTABLE' using errcode = '42501';
  end if;

  v_role := public.current_app_role();

  if v_role in ('developer','admin') then
    -- Developers/admins may not rewrite client-authored content.
    if new.title is distinct from old.title
       or new.description is distinct from old.description
       or new.initial_idea is distinct from old.initial_idea
       or new.industry is distinct from old.industry
       or new.analysis_context is distinct from old.analysis_context then
      raise exception 'DEVELOPER_CANNOT_EDIT_CLIENT_CONTENT' using errcode = '42501';
    end if;
    return new;
  end if;

  if not public.can_edit_project(old.id) then
    raise exception 'FORBIDDEN_PROJECT_UPDATE' using errcode = '42501';
  end if;

  -- Clients may not change developer-managed fields.
  if new.assigned_developer_id is distinct from old.assigned_developer_id
     or new.assigned_at is distinct from old.assigned_at then
    raise exception 'FORBIDDEN_ASSIGNMENT_CHANGE' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists projects_guard_update on public.projects;
create trigger projects_guard_update before update on public.projects
for each row execute function public.guard_project_update();

-- Validated status state machine. Runs for every update, including service
-- role updates, except when auth.uid() is null (SQL/admin tooling).
create or replace function public.enforce_project_status_transition()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_allowed boolean := false;
  v_pair text := old.status || '->' || new.status;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  -- Edges that are valid for some actor.
  if v_pair not in (
    'draft->analyzing',
    'draft->archived',
    'analyzing->clarification_required',
    'analyzing->awaiting_client_review',
    'analyzing->draft',
    'clarification_required->awaiting_client_review',
    'awaiting_client_review->clarification_required',
    'awaiting_client_review->ready_for_submission',
    'awaiting_client_review->submitted_for_review',
    'ready_for_submission->awaiting_client_review',
    'ready_for_submission->submitted_for_review',
    'submitted_for_review->developer_clarification_required',
    'submitted_for_review->accepted',
    'submitted_for_review->rejected',
    'submitted_for_review->archived',
    'developer_clarification_required->submitted_for_review',
    'developer_clarification_required->accepted',
    'developer_clarification_required->rejected',
    'developer_clarification_required->archived',
    'rejected->awaiting_client_review',
    'rejected->archived',
    'accepted->in_development',
    'accepted->archived',
    'in_development->completed',
    'in_development->archived',
    'completed->archived'
  ) then
    raise exception 'INVALID_STATUS_TRANSITION: %', v_pair using errcode = '23514';
  end if;

  if v_actor is null then
    return new;
  end if;

  v_role := public.current_app_role();

  if v_role in ('developer','admin') then
    if v_role = 'developer' and v_pair in ('completed->archived','submitted_for_review->archived') then
      -- Developers can manage their queue, admins can archive anything.
      v_allowed := true;
    elsif v_pair in (
      'submitted_for_review->developer_clarification_required',
      'submitted_for_review->accepted',
      'submitted_for_review->rejected',
      'submitted_for_review->archived',
      'developer_clarification_required->accepted',
      'developer_clarification_required->rejected',
      'developer_clarification_required->archived',
      'rejected->archived',
      'accepted->in_development',
      'accepted->archived',
      'in_development->completed',
      'in_development->archived',
      'completed->archived'
    ) then
      v_allowed := true;
    end if;
  elsif public.can_edit_project(old.id) then
    if v_pair in (
      'draft->analyzing',
      'draft->archived',
      'analyzing->clarification_required',
      'analyzing->awaiting_client_review',
      'analyzing->draft',
      'clarification_required->awaiting_client_review',
      'awaiting_client_review->clarification_required',
      'awaiting_client_review->ready_for_submission',
      'awaiting_client_review->submitted_for_review',
      'ready_for_submission->awaiting_client_review',
      'ready_for_submission->submitted_for_review',
      'developer_clarification_required->submitted_for_review',
      'rejected->awaiting_client_review'
    ) then
      v_allowed := true;
    end if;
  end if;

  if not v_allowed then
    raise exception 'FORBIDDEN_STATUS_TRANSITION: %', v_pair using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists projects_enforce_status on public.projects;
create trigger projects_enforce_status before update of status on public.projects
for each row execute function public.enforce_project_status_transition();

-- Record every status transition in the audit log.
create or replace function public.audit_project_status_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.audit_events (project_id, actor_id, actor_role, event_type, title, detail, metadata)
    values (
      new.id, auth.uid(), public.current_app_role(), 'status_changed',
      'Project status changed',
      old.status || ' → ' || new.status,
      jsonb_build_object('from', old.status, 'to', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists projects_audit_status on public.projects;
create trigger projects_audit_status after update of status on public.projects
for each row execute function public.audit_project_status_change();

-- Members: owners manage invitations; nobody can create a second owner.
create or replace function public.guard_project_member()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner from public.projects where id = new.project_id;
  if new.role = 'owner' and new.user_id is distinct from v_owner then
    raise exception 'ONLY_PROJECT_OWNER_CAN_BE_OWNER' using errcode = '42501';
  end if;
  if new.user_id = v_owner then
    new.role := 'owner';
  end if;
  return new;
end;
$$;

drop trigger if exists project_members_guard on public.project_members;
create trigger project_members_guard before insert or update on public.project_members
for each row execute function public.guard_project_member();

-- Clients may only update a clarification request to mark it responded.
create or replace function public.guard_clarification_request_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_developer_or_admin() then
    if not public.can_edit_project(old.project_id) then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;
    if new.status <> 'responded' or old.status <> 'open' then
      raise exception 'FORBIDDEN_CLARIFICATION_UPDATE' using errcode = '42501';
    end if;
    if new.message is distinct from old.message
       or new.subject is distinct from old.subject
       or new.requested_by is distinct from old.requested_by
       or new.project_id is distinct from old.project_id then
      raise exception 'FORBIDDEN_CLARIFICATION_UPDATE' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists clarification_requests_guard on public.developer_clarification_requests;
create trigger clarification_requests_guard before update on public.developer_clarification_requests
for each row execute function public.guard_clarification_request_update();

-- ---------------------------------------------------------------------------
-- 6. RPC functions used by the server (still session-scoped, no service key)
-- ---------------------------------------------------------------------------

create or replace function public.append_audit_event(
  p_project_id uuid,
  p_event_type text,
  p_title text,
  p_detail text default '',
  p_metadata jsonb default '{}'::jsonb
)
returns public.audit_events
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.audit_events;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if p_project_id is not null and not public.has_project_access(p_project_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  insert into public.audit_events (project_id, actor_id, actor_role, event_type, title, detail, metadata)
  values (p_project_id, auth.uid(), public.current_app_role(), p_event_type, p_title, coalesce(p_detail, ''), coalesce(p_metadata, '{}'::jsonb))
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.record_ai_execution(
  p_project_id uuid,
  p_stage text,
  p_provider text,
  p_model text,
  p_status text,
  p_latency_ms integer default null,
  p_prompt_tokens integer default null,
  p_output_tokens integer default null,
  p_error text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if p_project_id is not null and not public.has_project_access(p_project_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  insert into public.ai_executions (project_id, stage, provider, model, status, latency_ms, prompt_tokens, output_tokens, error, metadata)
  values (p_project_id, p_stage, coalesce(p_provider, 'gemini'), p_model, p_status, p_latency_ms, p_prompt_tokens, p_output_tokens, p_error, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

grant execute on function public.append_audit_event(uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.record_ai_execution(uuid, text, text, text, text, integer, integer, integer, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.project_members enable row level security;
alter table public.project_submissions enable row level security;
alter table public.developer_clarification_requests enable row level security;
alter table public.clarification_responses enable row level security;
alter table public.developer_notes enable row level security;
alter table public.audit_events enable row level security;
alter table public.ai_executions enable row level security;
alter table public.requirement_revisions enable row level security;

-- profiles
drop policy if exists "profiles read own or developer" on public.profiles;
create policy "profiles read own or developer" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select public.is_developer_or_admin()));

drop policy if exists "profiles update own name" on public.profiles;
create policy "profiles update own name" on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- projects (replace the original owner-only policies)
drop policy if exists "owners manage their projects" on public.projects;
drop policy if exists "projects insert own" on public.projects;
drop policy if exists "projects select accessible" on public.projects;
drop policy if exists "projects update accessible" on public.projects;
drop policy if exists "projects delete draft owner" on public.projects;

create policy "projects insert own" on public.projects
for insert to authenticated
with check (user_id = (select auth.uid()) and status = 'draft');

create policy "projects select accessible" on public.projects
for select to authenticated
using (
  (select public.is_project_member(id))
  or ((select public.is_developer_or_admin()) and (select public.is_handover_status(status)))
);

create policy "projects update accessible" on public.projects
for update to authenticated
using (
  (select public.can_edit_project(id))
  or ((select public.is_developer_or_admin()) and (select public.is_handover_status(status)))
)
with check (
  (select public.can_edit_project(id))
  or ((select public.is_developer_or_admin()) and (select public.is_handover_status(status)))
);

create policy "projects delete draft owner" on public.projects
for delete to authenticated
using ((select public.project_role(id)) = 'owner' and status = 'draft');

-- requirements
drop policy if exists "owners manage project requirements" on public.requirements;
drop policy if exists "requirements select accessible" on public.requirements;
drop policy if exists "requirements insert editor" on public.requirements;
drop policy if exists "requirements update editor" on public.requirements;
drop policy if exists "requirements delete editor" on public.requirements;

create policy "requirements select accessible" on public.requirements
for select to authenticated
using ((select public.has_project_access(project_id)));

create policy "requirements insert editor" on public.requirements
for insert to authenticated
with check ((select public.can_edit_project(project_id)));

create policy "requirements update editor" on public.requirements
for update to authenticated
using ((select public.can_edit_project(project_id)))
with check ((select public.can_edit_project(project_id)));

create policy "requirements delete editor" on public.requirements
for delete to authenticated
using ((select public.can_edit_project(project_id)));

-- questions
drop policy if exists "owners manage project questions" on public.questions;
drop policy if exists "questions select accessible" on public.questions;
drop policy if exists "questions insert editor" on public.questions;
drop policy if exists "questions update editor" on public.questions;
drop policy if exists "questions delete editor" on public.questions;

create policy "questions select accessible" on public.questions
for select to authenticated
using ((select public.has_project_access(project_id)));

create policy "questions insert editor" on public.questions
for insert to authenticated
with check ((select public.can_edit_project(project_id)));

create policy "questions update editor" on public.questions
for update to authenticated
using ((select public.can_edit_project(project_id)))
with check ((select public.can_edit_project(project_id)));

create policy "questions delete editor" on public.questions
for delete to authenticated
using ((select public.can_edit_project(project_id)));

-- answers (append-only; no update/delete policies)
drop policy if exists "owners manage answers for their projects" on public.answers;
drop policy if exists "answers select accessible" on public.answers;
drop policy if exists "answers insert editor" on public.answers;

create policy "answers select accessible" on public.answers
for select to authenticated
using (
  exists (
    select 1 from public.questions q
    where q.id = answers.question_id
      and (select public.has_project_access(q.project_id))
  )
);

create policy "answers insert editor" on public.answers
for insert to authenticated
with check (
  exists (
    select 1 from public.questions q
    where q.id = answers.question_id
      and (select public.can_edit_project(q.project_id))
  )
);

-- briefs
drop policy if exists "owners manage project briefs" on public.briefs;
drop policy if exists "briefs select accessible" on public.briefs;
drop policy if exists "briefs insert editor" on public.briefs;
drop policy if exists "briefs update editor" on public.briefs;
drop policy if exists "briefs delete editor" on public.briefs;

create policy "briefs select accessible" on public.briefs
for select to authenticated
using ((select public.has_project_access(project_id)));

create policy "briefs insert editor" on public.briefs
for insert to authenticated
with check ((select public.can_edit_project(project_id)));

create policy "briefs update editor" on public.briefs
for update to authenticated
using ((select public.can_edit_project(project_id)))
with check ((select public.can_edit_project(project_id)));

create policy "briefs delete editor" on public.briefs
for delete to authenticated
using ((select public.can_edit_project(project_id)));

-- project_members
drop policy if exists "members read" on public.project_members;
drop policy if exists "owners insert members" on public.project_members;
drop policy if exists "owners update members" on public.project_members;
drop policy if exists "owners delete members" on public.project_members;

create policy "members read" on public.project_members
for select to authenticated
using (
  (select public.is_project_member(project_id))
  or (
    (select public.is_developer_or_admin())
    and (select public.has_project_access(project_id))
  )
);

create policy "owners insert members" on public.project_members
for insert to authenticated
with check ((select public.project_role(project_id)) = 'owner');

create policy "owners update members" on public.project_members
for update to authenticated
using ((select public.project_role(project_id)) = 'owner')
with check ((select public.project_role(project_id)) = 'owner');

create policy "owners delete members" on public.project_members
for delete to authenticated
using ((select public.project_role(project_id)) = 'owner' and role <> 'owner');

-- project_submissions
drop policy if exists "submissions read" on public.project_submissions;
drop policy if exists "submissions insert editor" on public.project_submissions;
drop policy if exists "submissions update developer" on public.project_submissions;

create policy "submissions read" on public.project_submissions
for select to authenticated
using ((select public.has_project_access(project_id)));

create policy "submissions insert editor" on public.project_submissions
for insert to authenticated
with check ((select public.can_edit_project(project_id)) and submitted_by = (select auth.uid()));

create policy "submissions update developer" on public.project_submissions
for update to authenticated
using ((select public.is_developer_or_admin()) and (select public.has_project_access(project_id)))
with check ((select public.is_developer_or_admin()) and (select public.has_project_access(project_id)));

-- developer_clarification_requests
drop policy if exists "clarification requests read" on public.developer_clarification_requests;
drop policy if exists "clarification requests insert developer" on public.developer_clarification_requests;
drop policy if exists "clarification requests update" on public.developer_clarification_requests;

create policy "clarification requests read" on public.developer_clarification_requests
for select to authenticated
using ((select public.has_project_access(project_id)));

create policy "clarification requests insert developer" on public.developer_clarification_requests
for insert to authenticated
with check (
  (select public.is_developer_or_admin())
  and (select public.has_project_access(project_id))
  and requested_by = (select auth.uid())
);

create policy "clarification requests update" on public.developer_clarification_requests
for update to authenticated
using ((select public.has_project_access(project_id)))
with check ((select public.has_project_access(project_id)));

-- clarification_responses
drop policy if exists "clarification responses read" on public.clarification_responses;
drop policy if exists "clarification responses insert editor" on public.clarification_responses;

create policy "clarification responses read" on public.clarification_responses
for select to authenticated
using ((select public.has_project_access(project_id)));

create policy "clarification responses insert editor" on public.clarification_responses
for insert to authenticated
with check (
  (select public.can_edit_project(project_id))
  and responded_by = (select auth.uid())
  and exists (
    select 1 from public.developer_clarification_requests r
    where r.id = request_id and r.project_id = clarification_responses.project_id and r.status = 'open'
  )
);

-- developer_notes: developer/admin only. No client policy at all.
drop policy if exists "developer notes manage" on public.developer_notes;
drop policy if exists "developer notes select" on public.developer_notes;
drop policy if exists "developer notes insert" on public.developer_notes;
drop policy if exists "developer notes update" on public.developer_notes;
drop policy if exists "developer notes delete" on public.developer_notes;

create policy "developer notes select" on public.developer_notes
for select to authenticated
using ((select public.is_developer_or_admin()) and (select public.has_project_access(project_id)));

create policy "developer notes insert" on public.developer_notes
for insert to authenticated
with check (
  (select public.is_developer_or_admin())
  and (select public.has_project_access(project_id))
  and author_id = (select auth.uid())
);

create policy "developer notes update" on public.developer_notes
for update to authenticated
using (
  (select public.is_developer_or_admin())
  and (select public.has_project_access(project_id))
  and ((select public.is_admin()) or author_id = (select auth.uid()))
)
with check (
  (select public.is_developer_or_admin())
  and (select public.has_project_access(project_id))
  and ((select public.is_admin()) or author_id = (select auth.uid()))
);

create policy "developer notes delete" on public.developer_notes
for delete to authenticated
using (
  (select public.is_developer_or_admin())
  and (select public.has_project_access(project_id))
  and ((select public.is_admin()) or author_id = (select auth.uid()))
);

-- audit_events: read for project members/assigned developers; admin reads all.
drop policy if exists "audit events read" on public.audit_events;
create policy "audit events read" on public.audit_events
for select to authenticated
using (
  (project_id is not null and (select public.has_project_access(project_id)))
  or (project_id is null and (select public.is_admin()))
  or (select public.is_admin())
);

-- ai_executions: admins only read.
drop policy if exists "ai executions read admin" on public.ai_executions;
create policy "ai executions read admin" on public.ai_executions
for select to authenticated
using ((select public.is_admin()));

-- requirement_revisions
drop policy if exists "requirement revisions read" on public.requirement_revisions;
drop policy if exists "requirement revisions insert editor" on public.requirement_revisions;

create policy "requirement revisions read" on public.requirement_revisions
for select to authenticated
using ((select public.has_project_access(project_id)));

create policy "requirement revisions insert editor" on public.requirement_revisions
for insert to authenticated
with check ((select public.can_edit_project(project_id)));

-- ---------------------------------------------------------------------------
-- 8. Gap and risk items (persisted from the Gap & Risk agent) + display names
-- ---------------------------------------------------------------------------

create table if not exists public.project_gaps (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null check (kind in ('missing_information','ambiguity','contradiction','dependency','risk')),
  title text not null,
  description text not null,
  severity text not null check (severity in ('critical','high','medium','low')),
  impact text not null default '',
  resolution text not null default '',
  requirement_ids uuid[] not null default '{}',
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_project_gaps_project on public.project_gaps(project_id);

drop trigger if exists project_gaps_touch_updated_at on public.project_gaps;
create trigger project_gaps_touch_updated_at before update on public.project_gaps
for each row execute function public.touch_updated_at();

alter table public.project_gaps enable row level security;

drop policy if exists "project gaps select accessible" on public.project_gaps;
drop policy if exists "project gaps insert editor" on public.project_gaps;
drop policy if exists "project gaps update editor" on public.project_gaps;
drop policy if exists "project gaps delete editor" on public.project_gaps;

create policy "project gaps select accessible" on public.project_gaps
for select to authenticated
using ((select public.has_project_access(project_id)));

create policy "project gaps insert editor" on public.project_gaps
for insert to authenticated
with check ((select public.can_edit_project(project_id)));

create policy "project gaps update editor" on public.project_gaps
for update to authenticated
using ((select public.can_edit_project(project_id)))
with check ((select public.can_edit_project(project_id)));

create policy "project gaps delete editor" on public.project_gaps
for delete to authenticated
using ((select public.can_edit_project(project_id)));

alter table public.project_submissions add column if not exists submitted_by_name text;
alter table public.developer_clarification_requests add column if not exists requested_by_name text;
alter table public.clarification_responses add column if not exists responded_by_name text;
