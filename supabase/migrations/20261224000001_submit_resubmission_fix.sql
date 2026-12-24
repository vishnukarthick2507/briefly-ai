-- Briefly AI — corrective migration: preserve developer_clarification_required
-- in submit_project_for_review() after production_readiness redefinition.
-- Run after 20261222000000_production_readiness.sql.
--
-- The production_readiness migration redefined submit_project_for_review() as
-- SECURITY DEFINER but dropped 'developer_clarification_required' from the
-- allowed submission statuses. This corrective migration restores that status
-- so clients can resubmit after developer clarification, while keeping all
-- production_readiness features (immutable snapshot, version computation,
-- open-clarification check, SECURITY DEFINER).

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
  -- CORRECTED: includes developer_clarification_required (from submit_resubmission_states)
  if v_project.status not in (
    'clarification_required','awaiting_client_review','ready_for_submission',
    'developer_clarification_required','rejected'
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

  -- CORRECTED: also move developer_clarification_required to awaiting_client_review
  if v_project.status in ('clarification_required','rejected','developer_clarification_required') then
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