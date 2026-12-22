-- Briefly AI — corrective security migration.
-- Run after 20261219000000_security_hardening.sql.
-- Non-destructive: corrects trigger/RLS interaction and admin assignment access.

-- ---------------------------------------------------------------------------
-- 1. Fix guard_clarification_request_update for trigger-driven updates.
-- SECURITY DEFINER does not change auth.uid(). A direct client UPDATE runs
-- the guard at trigger depth 1. An update issued from inside a trigger runs
-- at depth > 1. Only the narrow open -> responded transition is allowed when
-- triggered, and only when no other field changes.
-- ---------------------------------------------------------------------------

create or replace function public.guard_clarification_request_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then
    return new; -- service role / SQL tooling
  end if;

  -- Trigger-driven (nested) updates: allow only the narrow transition, verified
  -- by a trigger-scoped flag plus nested depth.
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

  -- Direct client updates are never allowed for non-developers/admins.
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
-- 2. Fix mark_clarification_request_responded: verify response ownership,
--    request existence, project_id match, and open status before updating.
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
    return new; -- service role inserts are handled by application/SQL tooling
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

-- Recreate trigger (idempotent).
drop trigger if exists clarification_responses_mark_request on public.clarification_responses;
create trigger clarification_responses_mark_request
after insert on public.clarification_responses
for each row
execute function public.mark_clarification_request_responded();

-- ---------------------------------------------------------------------------
-- 3. Allow administrators to update projects (including assignment) even when
--    the project is not yet in a handover status. Developers remain limited
--    to handover-status projects. Clients remain limited to editable projects.
-- ---------------------------------------------------------------------------

drop policy if exists "projects update accessible" on public.projects;
drop policy if exists "projects update accessible admin" on public.projects;

create policy "projects update accessible" on public.projects
for update to authenticated
using (
  (select public.can_edit_project(id))
  or (select public.is_admin())
  or ((select public.is_developer_or_admin()) and (select public.is_handover_status(status)))
)
with check (
  (select public.can_edit_project(id))
  or (select public.is_admin())
  or ((select public.is_developer_or_admin()) and (select public.is_handover_status(status)))
);

-- ---------------------------------------------------------------------------
-- 4. Restrict admins on non-handover projects to assignment fields only.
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
    -- Never rewrite client-authored content.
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

    -- Developers may not change assignment.
    if v_role = 'developer' and (
      new.assigned_developer_id is distinct from old.assigned_developer_id
      or new.assigned_at is distinct from old.assigned_at
    ) then
      raise exception 'FORBIDDEN_ASSIGNMENT_CHANGE' using errcode = '42501';
    end if;

    -- Developers only on handover-status projects.
    if v_role = 'developer' and not public.is_handover_status(old.status) then
      raise exception 'FORBIDDEN_PROJECT_UPDATE' using errcode = '42501';
    end if;

    -- Admins on non-handover projects may change ONLY assignment fields.
    -- Explicit allowlist: every other column must remain unchanged.
    if v_role = 'admin' and not public.is_handover_status(old.status) then
      if new.id is distinct from old.id
         or new.user_id is distinct from old.user_id
         or new.title is distinct from old.title
         or new.description is distinct from old.description
         or new.status is distinct from old.status
         or new.created_at is distinct from old.created_at
         -- updated_at is server-managed by projects_touch_updated_at and is
         -- overwritten regardless of client input, so it is not checked here.
         or new.industry is distinct from old.industry
         or new.initial_idea is distinct from old.initial_idea
         or new.business_domain is distinct from old.business_domain
         or new.target_audience is distinct from old.target_audience
         or new.expected_outcome is distinct from old.expected_outcome
         or new.budget is distinct from old.budget
         or new.timeline is distinct from old.timeline
         or new.constraints is distinct from old.constraints
         or new.analysis_context is distinct from old.analysis_context
         or new.submitted_at is distinct from old.submitted_at
         or new.submitted_brief_id is distinct from old.submitted_brief_id
         or new.submitted_brief_version is distinct from old.submitted_brief_version then
        raise exception 'ADMIN_ASSIGNMENT_ONLY_ON_NON_HANDOVER' using errcode = '42501';
      end if;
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
-- 5. Profile email protection (reaffirm; idempotent).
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
-- 6. Defensive RLS enablement.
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
