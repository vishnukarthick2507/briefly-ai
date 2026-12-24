-- Preserve resubmission after developer clarification or a rejected handover.
-- Clients may move these states back to the developer queue through the
-- existing validated status transitions.

create or replace function public.submit_project_for_review(
  p_project_id uuid,
  p_checklist jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_brief public.briefs%rowtype;
  v_sub public.project_submissions%rowtype;
  v_snapshot jsonb;
  v_name text;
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
  if v_project.status not in ('clarification_required', 'awaiting_client_review', 'ready_for_submission', 'developer_clarification_required', 'rejected') then
    raise exception 'PROJECT_NOT_SUBMITTABLE' using errcode = 'P0001';
  end if;

  select * into v_brief
  from public.briefs
  where project_id = p_project_id
  order by version desc
  limit 1;
  if not found then
    raise exception 'BRIEF_REQUIRED' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'requirements', coalesce(jsonb_agg(jsonb_build_object(
      'code', code, 'status', status, 'approvalStatus', approval_status
    )), '[]'::jsonb),
    'generatedAt', now()
  )
  into v_snapshot
  from public.requirements
  where project_id = p_project_id;

  if v_project.status in ('clarification_required', 'rejected') then
    update public.projects set status = 'awaiting_client_review' where id = p_project_id;
  end if;

  select coalesce(full_name, '') into v_name from public.profiles where id = v_actor;

  insert into public.project_submissions (
    project_id, submitted_by, submitted_by_name, brief_id, brief_version, checklist, approval_snapshot
  )
  values (
    p_project_id, v_actor, coalesce(v_name, ''), v_brief.id, v_brief.version,
    coalesce(p_checklist, '{}'::jsonb), v_snapshot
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
    'Brief v' || v_brief.version || ' submitted to the developer queue.',
    jsonb_build_object('submissionId', v_sub.id)
  );

  return jsonb_build_object(
    'submissionId', v_sub.id,
    'briefId', v_brief.id,
    'briefVersion', v_brief.version,
    'status', 'submitted_for_review'
  );
end;
$$;

revoke all on function public.submit_project_for_review(uuid, jsonb) from public;
grant execute on function public.submit_project_for_review(uuid, jsonb) to authenticated;
