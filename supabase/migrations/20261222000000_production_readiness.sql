-- Briefly AI — production readiness migration.
-- Adds immutable submission snapshots, versioned resubmissions, frozen content
-- while under review, assigned-only developer access, secure admin role changes,
-- atomic clarification/review functions, and email delivery records.

-- ---------------------------------------------------------------------------
-- 1. Content edit rules and developer access
-- ---------------------------------------------------------------------------

create or replace function public.can_edit_project_content(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.can_edit_project(p_project_id)
    and exists (
      select 1 from public.projects p
      where p.id = p_project_id
        and p.status in (
          'draft','analyzing','clarification_required','awaiting_client_review',
          'ready_for_submission','developer_clarification_required','rejected'
        )
    );
$$;

create or replace function public.has_project_access(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin()
    or public.is_project_member(p_project_id)
    or (
      public.is_developer_or_admin()
      and exists (
        select 1 from public.projects p
        where p.id = p_project_id
          and p.assigned_developer_id = auth.uid()
          and public.is_handover_status(p.status)
      )
    );
$$;

grant execute on function public.can_edit_project_content(uuid) to authenticated;
grant execute on function public.has_project_access(uuid) to authenticated;

drop policy if exists "projects select accessible" on public.projects;
drop policy if exists "projects update accessible" on public.projects;
drop policy if exists "projects select admin" on public.projects;

create policy "projects select accessible" on public.projects
for select to authenticated
using ((select public.has_project_access(id)));

create policy "projects update accessible" on public.projects
for update to authenticated
using ((select public.can_edit_project(id)) or (select public.has_project_access(id)))
with check ((select public.can_edit_project(id)) or (select public.has_project_access(id)));

-- Profiles: developers only see profiles tied to their assigned projects.
drop policy if exists "profiles read own or developer" on public.profiles;
create policy "profiles read own or developer" on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or (select public.is_admin())
  or (
    (select public.is_developer_or_admin())
    and exists (
      select 1 from public.projects p
      where p.user_id = profiles.id
        and p.assigned_developer_id = (select auth.uid())
        and (select public.is_handover_status(p.status))
    )
  )
);

-- Content tables use content-edit rules, which freeze submitted projects.
drop policy if exists "requirements insert editor" on public.requirements;
drop policy if exists "requirements update editor" on public.requirements;
drop policy if exists "requirements delete editor" on public.requirements;
create policy "requirements insert editor" on public.requirements
for insert to authenticated with check ((select public.can_edit_project_content(project_id)));
create policy "requirements update editor" on public.requirements
for update to authenticated
using ((select public.can_edit_project_content(project_id)))
with check ((select public.can_edit_project_content(project_id)));
create policy "requirements delete editor" on public.requirements
for delete to authenticated using ((select public.can_edit_project_content(project_id)));

drop policy if exists "questions insert editor" on public.questions;
drop policy if exists "questions update editor" on public.questions;
drop policy if exists "questions delete editor" on public.questions;
create policy "questions insert editor" on public.questions
for insert to authenticated with check ((select public.can_edit_project_content(project_id)));
create policy "questions update editor" on public.questions
for update to authenticated
using ((select public.can_edit_project_content(project_id)))
with check ((select public.can_edit_project_content(project_id)));
create policy "questions delete editor" on public.questions
for delete to authenticated using ((select public.can_edit_project_content(project_id)));

drop policy if exists "answers insert editor" on public.answers;
create policy "answers insert editor" on public.answers
for insert to authenticated
with check (
  exists (
    select 1 from public.questions q
    where q.id = answers.question_id
      and (select public.can_edit_project_content(q.project_id))
  )
);

drop policy if exists "briefs insert editor" on public.briefs;
drop policy if exists "briefs update editor" on public.briefs;
drop policy if exists "briefs delete editor" on public.briefs;
create policy "briefs insert editor" on public.briefs
for insert to authenticated with check ((select public.can_edit_project_content(project_id)));
create policy "briefs update editor" on public.briefs
for update to authenticated
using ((select public.can_edit_project_content(project_id)))
with check ((select public.can_edit_project_content(project_id)));
create policy "briefs delete editor" on public.briefs
for delete to authenticated using ((select public.can_edit_project_content(project_id)));

drop policy if exists "project gaps insert editor" on public.project_gaps;
drop policy if exists "project gaps update editor" on public.project_gaps;
drop policy if exists "project gaps delete editor" on public.project_gaps;
create policy "project gaps insert editor" on public.project_gaps
for insert to authenticated with check ((select public.can_edit_project_content(project_id)));
create policy "project gaps update editor" on public.project_gaps
for update to authenticated
using ((select public.can_edit_project_content(project_id)))
with check ((select public.can_edit_project_content(project_id)));
create policy "project gaps delete editor" on public.project_gaps
for delete to authenticated using ((select public.can_edit_project_content(project_id)));

drop policy if exists "requirement revisions insert editor" on public.requirement_revisions;
create policy "requirement revisions insert editor" on public.requirement_revisions
for insert to authenticated with check ((select public.can_edit_project_content(project_id)));

drop policy if exists "clarification responses insert editor" on public.clarification_responses;
create policy "clarification responses insert editor" on public.clarification_responses
for insert to authenticated
with check (
  (select public.can_edit_project_content(project_id))
  and responded_by = (select auth.uid())
  and exists (
    select 1 from public.projects p
    where p.id = clarification_responses.project_id
      and p.status = 'developer_clarification_required'
  )
  and exists (
    select 1 from public.developer_clarification_requests r
    where r.id = request_id
      and r.project_id = clarification_responses.project_id
      and r.status = 'open'
  )
);

drop policy if exists "clarification requests insert developer" on public.developer_clarification_requests;
create policy "clarification requests insert developer" on public.developer_clarification_requests
for insert to authenticated
with check (
  (select public.is_developer_or_admin())
  and (select public.has_project_access(project_id))
  and requested_by = (select auth.uid())
  and exists (
    select 1 from public.projects p
    where p.id = project_id and p.status in ('submitted_for_review','developer_clarification_required')
  )
);

-- ---------------------------------------------------------------------------
-- 2. Status transitions: allow client return to review after clarification
-- ---------------------------------------------------------------------------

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
    'developer_clarification_required->awaiting_client_review',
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
    if v_pair in (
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
      'developer_clarification_required->awaiting_client_review',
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

-- Freeze client-authored project fields while a project is not editable.
create or replace function public.guard_project_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
begin
  if v_actor is null then
    return new;
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'PROJECT_OWNER_IMMUTABLE' using errcode = '42501';
  end if;

  v_role := public.current_app_role();

  if v_role in ('developer','admin') then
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

    if v_role = 'developer' and (
      new.assigned_developer_id is distinct from old.assigned_developer_id
      or new.assigned_at is distinct from old.assigned_at
    ) then
      raise exception 'FORBIDDEN_ASSIGNMENT_CHANGE' using errcode = '42501';
    end if;

    if v_role = 'developer' and (
      old.assigned_developer_id is distinct from v_actor
      or not public.is_handover_status(old.status)
    ) then
      raise exception 'FORBIDDEN_PROJECT_UPDATE' using errcode = '42501';
    end if;

    if v_role = 'admin' and not public.is_handover_status(old.status) then
      if new.id is distinct from old.id
         or new.user_id is distinct from old.user_id
         or new.title is distinct from old.title
         or new.description is distinct from old.description
         or new.status is distinct from old.status
         or new.created_at is distinct from old.created_at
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

  if old.status not in (
    'draft','analyzing','clarification_required','awaiting_client_review',
    'ready_for_submission','developer_clarification_required','rejected'
  ) then
    raise exception 'PROJECT_FROZEN' using errcode = '42501';
  end if;

  if new.assigned_developer_id is distinct from old.assigned_developer_id
     or new.assigned_at is distinct from old.assigned_at then
    raise exception 'FORBIDDEN_ASSIGNMENT_CHANGE' using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Submission snapshots, versions and immutability
-- ---------------------------------------------------------------------------

alter table public.project_submissions
  add column if not exists submission_version integer,
  add column if not exists snapshot jsonb not null default '{}'::jsonb;

with numbered as (
  select id, row_number() over (partition by project_id order by created_at, id) as rn
  from public.project_submissions
  where submission_version is null
)
update public.project_submissions s
set submission_version = n.rn
from numbered n
where n.id = s.id;

alter table public.project_submissions alter column submission_version set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'project_submissions_project_version_unique'
      and conrelid = 'public.project_submissions'::regclass
  ) then
    alter table public.project_submissions
      add constraint project_submissions_project_version_unique unique (project_id, submission_version);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'briefs_project_version_unique'
      and conrelid = 'public.briefs'::regclass
  ) then
    alter table public.briefs
      add constraint briefs_project_version_unique unique (project_id, version);
  end if;
end $$;

create index if not exists idx_email_pending on public.project_submissions(project_id, submission_version desc);

create or replace function public.guard_project_submission_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'SUBMISSIONS_IMMUTABLE' using errcode = '42501';
  end if;

  if new.id is distinct from old.id
     or new.project_id is distinct from old.project_id
     or new.submitted_by is distinct from old.submitted_by
     or new.submitted_by_name is distinct from old.submitted_by_name
     or new.brief_id is distinct from old.brief_id
     or new.brief_version is distinct from old.brief_version
     or new.submission_version is distinct from old.submission_version
     or new.checklist is distinct from old.checklist
     or new.approval_snapshot is distinct from old.approval_snapshot
     or new.snapshot is distinct from old.snapshot
     or new.created_at is distinct from old.created_at then
    raise exception 'SUBMISSIONS_IMMUTABLE' using errcode = '42501';
  end if;

  if old.decision is not null then
    if new.decision is distinct from old.decision
       or new.decision_reason is distinct from old.decision_reason
       or new.decided_by is distinct from old.decided_by
       or new.decided_at is distinct from old.decided_at then
      raise exception 'SUBMISSION_ALREADY_DECIDED' using errcode = '42501';
    end if;
  elsif new.decision is not null then
    if new.decided_by is null or new.decided_at is null then
      raise exception 'SUBMISSION_DECISION_INCOMPLETE' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists project_submissions_immutable on public.project_submissions;
create trigger project_submissions_immutable
before update or delete on public.project_submissions
for each row execute function public.guard_project_submission_mutation();

create or replace function public.guard_brief_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op in ('UPDATE','DELETE') and exists (
    select 1 from public.project_submissions where brief_id = old.id
  ) then
    raise exception 'IMMUTABLE_SUBMITTED_BRIEF' using errcode = '42501';
  end if;
  if tg_op in ('UPDATE','DELETE') and exists (
    select 1 from public.projects p
    where p.id = old.project_id
      and p.status in ('submitted_for_review','accepted','in_development','completed','archived')
  ) then
    raise exception 'PROJECT_FROZEN' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and exists (
    select 1 from public.projects p
    where p.id = new.project_id
      and p.status in ('submitted_for_review','accepted','in_development','completed','archived')
  ) then
    raise exception 'PROJECT_FROZEN' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists briefs_guard_mutation on public.briefs;
create trigger briefs_guard_mutation
before insert or update or delete on public.briefs
for each row execute function public.guard_brief_mutation();

-- ---------------------------------------------------------------------------
-- 4. Role management
-- ---------------------------------------------------------------------------

create or replace function public.prevent_profile_role_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then
    if current_setting('briefly.admin_role_change', true) = '1' and public.is_admin() then
      if new.id = old.id and new.email is not distinct from old.email then
        return new;
      end if;
    end if;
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

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_admin_count integer;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_role not in ('client','developer','admin') then
    raise exception 'INVALID_ROLE' using errcode = '23514';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'CANNOT_CHANGE_OWN_ROLE' using errcode = '42501';
  end if;

  select role into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_old = p_role then
    return jsonb_build_object('userId', p_user_id, 'role', p_role, 'previousRole', v_old, 'changed', false);
  end if;
  if v_old = 'admin' then
    select count(*) into v_admin_count from public.profiles where role = 'admin';
    if v_admin_count <= 1 then
      raise exception 'LAST_ADMIN' using errcode = '42501';
    end if;
  end if;

  perform set_config('briefly.admin_role_change', '1', true);
  update public.profiles set role = p_role where id = p_user_id;
  perform set_config('briefly.admin_role_change', '', true);

  insert into public.audit_events (project_id, actor_id, actor_role, event_type, title, detail, metadata)
  values (null, auth.uid(), 'admin', 'role_changed', 'User role changed',
    'Role ' || v_old || ' -> ' || p_role,
    jsonb_build_object('userId', p_user_id, 'previousRole', v_old, 'newRole', p_role));

  return jsonb_build_object('userId', p_user_id, 'role', p_role, 'previousRole', v_old, 'changed', true);
end;
$$;

revoke all on function public.admin_set_user_role(uuid, text) from public;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Atomic brief version creation
-- ---------------------------------------------------------------------------

create or replace function public.create_brief_version(
  p_project_id uuid,
  p_content jsonb,
  p_audit_status text,
  p_audit_report jsonb
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_version integer;
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_project from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not public.can_edit_project(p_project_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_project.status not in (
    'clarification_required','awaiting_client_review','ready_for_submission',
    'developer_clarification_required','rejected'
  ) then
    raise exception 'PROJECT_FROZEN' using errcode = '42501';
  end if;

  select coalesce(max(version), 0) + 1 into v_version
  from public.briefs where project_id = p_project_id;

  insert into public.briefs (project_id, version, content, audit_status, audit_report, created_by, model)
  values (p_project_id, v_version, p_content, p_audit_status, p_audit_report, v_actor, 'gemini')
  returning id into v_id;

  return jsonb_build_object('briefId', v_id, 'version', v_version);
end;
$$;

revoke all on function public.create_brief_version(uuid, jsonb, text, jsonb) from public;
grant execute on function public.create_brief_version(uuid, jsonb, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Atomic submission with full immutable snapshot and version
-- ---------------------------------------------------------------------------

create or replace function public.submit_project_for_review(
  p_project_id uuid,
  p_checklist jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_brief public.briefs%rowtype;
  v_sub public.project_submissions%rowtype;
  v_snapshot jsonb;
  v_approval jsonb;
  v_name text;
  v_sub_version integer;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_project from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not public.can_edit_project(p_project_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_project.status not in (
    'clarification_required','awaiting_client_review','ready_for_submission','rejected'
  ) then
    raise exception 'PROJECT_NOT_SUBMITTABLE' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.developer_clarification_requests
    where project_id = p_project_id and status = 'open'
  ) then
    raise exception 'OPEN_CLARIFICATIONS' using errcode = 'P0001';
  end if;

  select * into v_brief
  from public.briefs
  where project_id = p_project_id
  order by version desc
  limit 1;
  if not found then
    raise exception 'BRIEF_REQUIRED' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', code, 'status', status, 'approvalStatus', approval_status
  ) order by code), '[]'::jsonb)
  into v_approval
  from public.requirements
  where project_id = p_project_id;

  select jsonb_build_object(
    'brief', jsonb_build_object(
      'id', v_brief.id, 'version', v_brief.version, 'content', v_brief.content,
      'auditStatus', v_brief.audit_status, 'auditReport', v_brief.audit_report,
      'createdAt', v_brief.created_at, 'createdBy', v_brief.created_by
    ),
    'requirements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'code', r.code, 'title', r.title, 'description', r.description,
        'category', r.category, 'status', r.status, 'approvalStatus', r.approval_status,
        'sourceType', r.source_type, 'evidence', r.evidence, 'priority', r.priority
      ) order by r.code)
      from public.requirements r where r.project_id = p_project_id
    ), '[]'::jsonb),
    'gaps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'kind', g.kind, 'title', g.title, 'description', g.description,
        'severity', g.severity, 'impact', g.impact, 'resolution', g.resolution,
        'requirementIds', g.requirement_ids, 'status', g.status
      ) order by g.created_at)
      from public.project_gaps g where g.project_id = p_project_id
    ), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'question', q.question, 'reason', q.reason,
        'priority', q.priority, 'status', q.status, 'answerType', q.answer_type
      ) order by q.created_at)
      from public.questions q where q.project_id = p_project_id
    ), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'questionId', a.question_id, 'answer', a.answer,
        'answerStatus', a.answer_status, 'validationStatus', a.validation_status,
        'createdAt', a.created_at
      ) order by a.created_at)
      from public.answers a
      join public.questions q on q.id = a.question_id
      where q.project_id = p_project_id
    ), '[]'::jsonb),
    'generatedAt', now()
  ) into v_snapshot;

  select coalesce(max(submission_version), 0) + 1 into v_sub_version
  from public.project_submissions where project_id = p_project_id;

  if v_project.status in ('clarification_required','rejected') then
    update public.projects set status = 'awaiting_client_review' where id = p_project_id;
  end if;

  select coalesce(full_name, '') into v_name from public.profiles where id = v_actor;

  insert into public.project_submissions (
    project_id, submitted_by, submitted_by_name, brief_id, brief_version,
    submission_version, checklist, approval_snapshot, snapshot
  ) values (
    p_project_id, v_actor, coalesce(v_name, ''), v_brief.id, v_brief.version,
    v_sub_version, coalesce(p_checklist, '{}'::jsonb),
    jsonb_build_object('requirements', v_approval, 'generatedAt', now()),
    v_snapshot
  )
  returning * into v_sub;

  update public.projects
  set status = 'submitted_for_review',
      submitted_at = now(),
      submitted_brief_id = v_brief.id,
      submitted_brief_version = v_brief.version
  where id = p_project_id;

  perform public.append_audit_event(
    p_project_id,
    'brief_submitted',
    'Project submitted for review',
    'Brief v' || v_brief.version || ' submitted as submission #' || v_sub_version || '.',
    jsonb_build_object('submissionId', v_sub.id, 'submissionVersion', v_sub_version)
  );

  return jsonb_build_object(
    'submissionId', v_sub.id,
    'submissionVersion', v_sub_version,
    'briefId', v_brief.id,
    'briefVersion', v_brief.version,
    'status', 'submitted_for_review'
  );
end;
$$;

revoke all on function public.submit_project_for_review(uuid, jsonb) from public;
grant execute on function public.submit_project_for_review(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Atomic developer clarification and review functions
-- ---------------------------------------------------------------------------

create or replace function public.request_project_clarification(
  p_project_id uuid,
  p_subject text,
  p_message text
)
returns public.developer_clarification_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_row public.developer_clarification_requests;
  v_name text;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not public.is_developer_or_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select * into v_project from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not public.has_project_access(p_project_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_project.status not in ('submitted_for_review','developer_clarification_required') then
    raise exception 'PROJECT_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;
  if length(btrim(coalesce(p_subject,''))) < 3 or length(btrim(coalesce(p_message,''))) < 10 then
    raise exception 'VALIDATION_ERROR' using errcode = '23514';
  end if;

  select coalesce(full_name,'') into v_name from public.profiles where id = v_actor;
  insert into public.developer_clarification_requests (
    project_id, requested_by, requested_by_name, subject, message, status
  ) values (p_project_id, v_actor, v_name, btrim(p_subject), btrim(p_message), 'open')
  returning * into v_row;

  if v_project.status = 'submitted_for_review' then
    update public.projects set status = 'developer_clarification_required' where id = p_project_id;
  end if;

  perform public.append_audit_event(
    p_project_id, 'clarification_requested', 'Clarification requested',
    btrim(p_subject), jsonb_build_object('requestId', v_row.id)
  );
  return v_row;
end;
$$;

create or replace function public.respond_project_clarification(
  p_project_id uuid,
  p_request_id uuid,
  p_message text
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_req public.developer_clarification_requests%rowtype;
  v_resp public.clarification_responses%rowtype;
  v_name text;
  v_open integer;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_project from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not public.can_edit_project(p_project_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_project.status <> 'developer_clarification_required' then
    raise exception 'PROJECT_NOT_IN_CLARIFICATION' using errcode = 'P0001';
  end if;
  if length(btrim(coalesce(p_message,''))) < 2 then
    raise exception 'VALIDATION_ERROR' using errcode = '23514';
  end if;

  select * into v_req
  from public.developer_clarification_requests
  where id = p_request_id and project_id = p_project_id
  for update;
  if not found then
    raise exception 'CLARIFICATION_REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_req.status <> 'open' then
    raise exception 'CLARIFICATION_REQUEST_NOT_OPEN' using errcode = '42501';
  end if;

  select coalesce(full_name,'') into v_name from public.profiles where id = v_actor;
  insert into public.clarification_responses (
    request_id, project_id, responded_by, responded_by_name, message
  ) values (p_request_id, p_project_id, v_actor, v_name, btrim(p_message))
  returning * into v_resp;

  select count(*) into v_open
  from public.developer_clarification_requests
  where project_id = p_project_id and status = 'open';
  if v_open = 0 then
    update public.projects set status = 'awaiting_client_review' where id = p_project_id;
  end if;

  perform public.append_audit_event(
    p_project_id, 'clarification_responded', 'Clarification responded',
    btrim(p_message), jsonb_build_object('requestId', p_request_id, 'responseId', v_resp.id)
  );

  return jsonb_build_object(
    'responseId', v_resp.id,
    'status', case when v_open = 0 then 'awaiting_client_review' else 'developer_clarification_required' end
  );
end;
$$;

create or replace function public.review_project_submission(
  p_project_id uuid,
  p_decision text,
  p_reason text default null
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_sub public.project_submissions%rowtype;
  v_new_status text;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not public.is_developer_or_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_decision not in ('accepted','rejected') then
    raise exception 'INVALID_DECISION' using errcode = '23514';
  end if;
  select * into v_project from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if not public.has_project_access(p_project_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_project.status not in ('submitted_for_review','developer_clarification_required') then
    raise exception 'PROJECT_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.developer_clarification_requests
    where project_id = p_project_id and status = 'open'
  ) then
    raise exception 'OPEN_CLARIFICATIONS' using errcode = 'P0001';
  end if;

  select * into v_sub
  from public.project_submissions
  where project_id = p_project_id
  order by submission_version desc
  limit 1
  for update;
  if not found then
    raise exception 'SUBMISSION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_sub.decision is not null then
    raise exception 'SUBMISSION_ALREADY_DECIDED' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(btrim(coalesce(p_reason,''))) < 5 then
    raise exception 'REJECTION_REASON_REQUIRED' using errcode = '23514';
  end if;

  update public.project_submissions
  set decision = p_decision,
      decision_reason = nullif(btrim(coalesce(p_reason,'')), ''),
      decided_by = v_actor,
      decided_at = now()
  where id = v_sub.id;

  v_new_status := p_decision;
  update public.projects set status = v_new_status where id = p_project_id;

  perform public.append_audit_event(
    p_project_id,
    case when p_decision = 'accepted' then 'handover_accepted' else 'handover_rejected' end,
    case when p_decision = 'accepted' then 'Handover accepted' else 'Handover rejected' end,
    btrim(coalesce(p_reason,'')),
    jsonb_build_object('submissionId', v_sub.id, 'submissionVersion', v_sub.submission_version, 'decision', p_decision)
  );

  return jsonb_build_object(
    'submissionId', v_sub.id,
    'submissionVersion', v_sub.submission_version,
    'decision', p_decision,
    'status', v_new_status
  );
end;
$$;

revoke all on function public.request_project_clarification(uuid, text, text) from public;
revoke all on function public.respond_project_clarification(uuid, uuid, text) from public;
revoke all on function public.review_project_submission(uuid, text, text) from public;
grant execute on function public.request_project_clarification(uuid, text, text) to authenticated;
grant execute on function public.respond_project_clarification(uuid, uuid, text) to authenticated;
grant execute on function public.review_project_submission(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Email delivery records (server-only writes through service role)
-- ---------------------------------------------------------------------------

create table if not exists public.email_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  type text not null check (type in (
    'account_verification','password_reset','submission_confirmation',
    'developer_review_assignment','clarification_requested','developer_feedback',
    'submission_accepted','submission_rejected'
  )),
  recipient_email text not null,
  recipient_name text,
  subject text not null,
  status text not null default 'pending' check (status in ('pending','sent','failed','not_configured')),
  provider text,
  provider_message_id text,
  attempts integer not null default 0,
  last_error text,
  idempotency_key text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists idx_email_notifications_project on public.email_notifications(project_id, created_at desc);
create index if not exists idx_email_notifications_user on public.email_notifications(user_id, created_at desc);
create index if not exists idx_email_notifications_status on public.email_notifications(status, created_at desc);

drop trigger if exists email_notifications_touch_updated_at on public.email_notifications;
create trigger email_notifications_touch_updated_at before update on public.email_notifications
for each row execute function public.touch_updated_at();

alter table public.email_notifications enable row level security;

drop policy if exists "email notifications read admin" on public.email_notifications;
create policy "email notifications read admin" on public.email_notifications
for select to authenticated using ((select public.is_admin()));
