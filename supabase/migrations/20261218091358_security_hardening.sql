-- Briefly AI — security hardening migration.
-- Run after 20261218000000_multi_user_platform.sql.
-- Non-destructive: tightens RLS and adds a trigger. No data changes.

-- ---------------------------------------------------------------------------
-- 1. Clarification requests: only developers/admins may update them.
-- Clients submit responses through clarification_responses; a trigger below
-- marks the request as responded. Clients never update this table directly.
-- ---------------------------------------------------------------------------

drop policy if exists "clarification requests update" on public.developer_clarification_requests;
drop policy if exists "clarification requests update developer" on public.developer_clarification_requests;

create policy "clarification requests update developer" on public.developer_clarification_requests
for update to authenticated
using (
  (select public.is_developer_or_admin())
  and (select public.has_project_access(project_id))
)
with check (
  (select public.is_developer_or_admin())
  and (select public.has_project_access(project_id))
);

-- Guard: direct client updates are prohibited; trigger-driven updates only
-- allow the narrow open -> responded transition, verified by a trigger-scoped
-- flag plus nested depth. Developer/admin direct updates are restricted to
-- an explicit column allowlist.
create or replace function public.guard_clarification_request_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then
    return new; -- service role / SQL tooling
  end if;

  -- Trigger-driven (nested) updates: allow only the narrow transition, and only
  -- when our own trigger set the scoped flag. pg_trigger_depth alone is not
  -- sufficient because unrelated nested triggers could otherwise qualify.
  if pg_trigger_depth() > 1
     and current_setting('briefly.mark_responded', true) = '1' then
    if old.status = 'open'
       and new.status = 'responded'
       and old.responded_at is null
       and new.responded_at is not null
       and new.id is not distinct from old.id
       and new.project_id is not distinct from old.project_id
       and new.requested_by is not distinct from old.requested_by
       and new.requested_by_name is not distinct from old.requested_by_name
       and new.subject is not distinct from old.subject
       and new.message is not distinct from old.message
       and new.created_at is not distinct from old.created_at then
      return new;
    end if;
    raise exception 'FORBIDDEN_CLARIFICATION_UPDATE' using errcode = '42501';
  end if;

  -- Direct client updates are never allowed.
  if not public.is_developer_or_admin() then
    raise exception 'FORBIDDEN_CLARIFICATION_UPDATE' using errcode = '42501';
  end if;

  -- Developer/admin direct updates: explicit allowlist. Only status and
  -- responded_at may change; all other fields must remain unchanged.
  if new.id is distinct from old.id
     or new.project_id is distinct from old.project_id
     or new.requested_by is distinct from old.requested_by
     or new.requested_by_name is distinct from old.requested_by_name
     or new.subject is distinct from old.subject
     or new.message is distinct from old.message
     or new.created_at is distinct from old.created_at then
    raise exception 'FORBIDDEN_CLARIFICATION_UPDATE' using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Auto-mark a clarification request as responded when a response is inserted.
-- Runs as SECURITY DEFINER so the client's insert on clarification_responses
-- can flip the request status without direct UPDATE permission on the table.
-- ---------------------------------------------------------------------------

create or replace function public.mark_clarification_request_responded()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.developer_clarification_requests%rowtype;
begin
  -- Only the response owner may trigger this.
  if auth.uid() is null then
    return new; -- service role inserts handled by application/SQL tooling
  end if;
  if new.responded_by is distinct from auth.uid() then
    raise exception 'FORBIDDEN_RESPONSE_OWNER' using errcode = '42501';
  end if;

  select * into v_request
  from public.developer_clarification_requests
  where id = new.request_id
  for update;

  if not found then
    raise exception 'CLARIFICATION_REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_request.project_id is distinct from new.project_id then
    raise exception 'PROJECT_MISMATCH' using errcode = '42501';
  end if;

  if v_request.status <> 'open' then
    raise exception 'CLARIFICATION_REQUEST_NOT_OPEN' using errcode = '42501';
  end if;

  -- Set the scoped flag so the guard recognises this as our workflow.
  perform set_config('briefly.mark_responded', '1', true);

  update public.developer_clarification_requests
  set status = 'responded',
      responded_at = coalesce(responded_at, now())
  where id = new.request_id
    and project_id = new.project_id
    and status = 'open';

  if not found then
    raise exception 'CLARIFICATION_REQUEST_NOT_OPEN' using errcode = '42501';
  end if;

  -- Reset the scoped flag immediately after the trigger-driven update.
  perform set_config('briefly.mark_responded', '', true);

  return new;
end;
$$;

drop trigger if exists clarification_responses_mark_request on public.clarification_responses;
create trigger clarification_responses_mark_request
after insert on public.clarification_responses
for each row
execute function public.mark_clarification_request_responded();

-- ---------------------------------------------------------------------------
-- 3. Profiles: prevent authenticated users from changing their email (and role/id).
-- Email and role are managed by auth/Supabase or service role only.
-- ---------------------------------------------------------------------------

create or replace function public.prevent_profile_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if new.role is distinct from old.role then
      raise exception 'FORBIDDEN_ROLE_CHANGE' using errcode = '42501';
    end if;
    if new.id is distinct from old.id then
      raise exception 'FORBIDDEN_ID_CHANGE' using errcode = '42501';
    end if;
    if new.email is distinct from old.email then
      raise exception 'FORBIDDEN_EMAIL_CHANGE' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Guard project assignment: only admins may change assigned_developer_id /
--    assigned_at. Developers may update handover status but not reassign.
-- ---------------------------------------------------------------------------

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
       or new.business_domain is distinct from old.business_domain
       or new.target_audience is distinct from old.target_audience
       or new.expected_outcome is distinct from old.expected_outcome
       or new.budget is distinct from old.budget
       or new.timeline is distinct from old.timeline
       or new.constraints is distinct from old.constraints
       or new.analysis_context is distinct from old.analysis_context then
      raise exception 'DEVELOPER_CANNOT_EDIT_CLIENT_CONTENT' using errcode = '42501';
    end if;
    -- Only admins may change assignment.
    if v_role = 'developer' and (
      new.assigned_developer_id is distinct from old.assigned_developer_id
      or new.assigned_at is distinct from old.assigned_at
    ) then
      raise exception 'FORBIDDEN_ASSIGNMENT_CHANGE' using errcode = '42501';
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

-- ---------------------------------------------------------------------------
-- 5. Ensure RLS is enabled on all tables (idempotent, defensive).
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
alter table public.project_gaps enable row level security;
alter table public.projects enable row level security;
alter table public.requirements enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;
alter table public.briefs enable row level security;;
