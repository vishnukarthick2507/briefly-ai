-- Workflow integrity: atomic, idempotent mutations for the six-agent workflow.
-- These functions run as the signed-in user (security invoker), so RLS still
-- applies. The project row is locked FOR UPDATE to serialise concurrent writes.

-- ---------------------------------------------------------------------------
-- 1. Apply validated answer effects in one transaction
--    * unique requirement codes for every new requirement
--    * follow-up questions are stored for conflict answers too
--    * duplicate follow-up questions are not inserted
--    * project status moves with the open-question count
-- ---------------------------------------------------------------------------
create or replace function public.apply_answer_effects(
  p_project_id uuid,
  p_question_id uuid,
  p_answer text,
  p_answer_status text,
  p_validation_status text,
  p_validation_notes text,
  p_question_status text,
  p_updates jsonb default '[]'::jsonb,
  p_new_requirements jsonb default '[]'::jsonb,
  p_follow_up jsonb default null,
  p_linked_requirement_id uuid default null,
  p_resolve_gaps boolean default false
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_question public.questions%rowtype;
  v_answer_id uuid;
  v_update jsonb;
  v_nr jsonb;
  v_req_id uuid;
  v_code text;
  v_code_num integer;
  v_follow_id uuid;
  v_open_count integer;
  v_next_status text;
  v_inserted_codes text[] := array[]::text[];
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

  select * into v_question
  from public.questions
  where id = p_question_id and project_id = p_project_id
  for update;
  if not found then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.answers (question_id, answer, answer_status, validation_status, validation_notes, answered_by)
  values (p_question_id, p_answer, p_answer_status, p_validation_status, p_validation_notes, v_actor)
  returning id into v_answer_id;

  update public.questions
  set status = p_question_status, answered_at = now()
  where id = p_question_id;

  if p_validation_status <> 'conflict' then
    -- Requirement updates with revision history.
    for v_update in select * from jsonb_array_elements(coalesce(p_updates, '[]'::jsonb)) loop
      update public.requirements
      set status = v_update->'after'->>'status',
          description = v_update->'after'->>'description',
          evidence = v_update->'after'->>'evidence',
          source_type = v_update->'after'->>'sourceType',
          approval_status = v_update->'after'->>'approvalStatus'
      where id = (v_update->>'requirementId')::uuid
        and project_id = p_project_id;
      if not found then
        raise exception 'REQUIREMENT_NOT_FOUND' using errcode = 'P0002';
      end if;

      insert into public.requirement_revisions (project_id, requirement_id, changed_by, change_type, before, after)
      values (p_project_id, (v_update->>'requirementId')::uuid, v_actor, 'updated_from_answer', v_update->'before', v_update->'after');
    end loop;

    -- New requirements. Serialise code allocation per project.
    if jsonb_array_length(coalesce(p_new_requirements, '[]'::jsonb)) > 0 then
      perform pg_advisory_xact_lock(hashtext('briefly-requirements:' || p_project_id::text));
      select coalesce(max(nullif(substring(code from '([0-9]+)$'), '')::int), 0)
      into v_code_num
      from public.requirements
      where project_id = p_project_id;

      for v_nr in select * from jsonb_array_elements(p_new_requirements) loop
        v_code_num := v_code_num + 1;
        v_code := 'REQ-' || lpad(v_code_num::text, 3, '0');
        insert into public.requirements (
          project_id, code, title, description, category, status, evidence,
          source_type, approval_status, priority, confidence
        )
        values (
          p_project_id, v_code, v_nr->>'title', v_nr->>'description', v_nr->>'category',
          v_nr->>'status', v_nr->>'evidence', v_nr->>'sourceType', v_nr->>'approvalStatus',
          v_nr->>'priority', nullif(v_nr->>'confidence', '')::double precision
        )
        returning id into v_req_id;
        v_inserted_codes := array_append(v_inserted_codes, v_code);

        insert into public.requirement_revisions (project_id, requirement_id, changed_by, change_type, after)
        values (p_project_id, v_req_id, v_actor, 'updated_from_answer', v_nr);
      end loop;
    end if;

    if p_resolve_gaps and p_linked_requirement_id is not null then
      update public.project_gaps
      set status = 'resolved'
      where project_id = p_project_id
        and status = 'open'
        and requirement_ids @> array[p_linked_requirement_id];
    end if;
  end if;

  -- Follow-up questions are saved for every validation result, including conflict.
  if p_follow_up is not null and jsonb_typeof(p_follow_up) = 'object' then
    if length(btrim(coalesce(p_follow_up->>'question', ''))) > 0
       and not exists (
         select 1 from public.questions q
         where q.project_id = p_project_id
           and lower(btrim(q.question)) = lower(btrim(p_follow_up->>'question'))
       ) then
      insert into public.questions (
        project_id, requirement_id, question, reason, priority, answer_type, options, status
      )
      values (
        p_project_id,
        p_linked_requirement_id,
        btrim(p_follow_up->>'question'),
        coalesce(p_follow_up->>'reason', ''),
        coalesce(nullif(p_follow_up->>'priority', ''), 'medium'),
        coalesce(nullif(p_follow_up->>'answerType', ''), 'text'),
        coalesce(p_follow_up->'options', '[]'::jsonb),
        'open'
      )
      returning id into v_follow_id;
    end if;
  end if;

  -- Keep the project status aligned with the open-question count while in the
  -- client interview stages. Other statuses are owned by their own flows.
  if v_project.status in ('clarification_required', 'awaiting_client_review') then
    select count(*) into v_open_count
    from public.questions
    where project_id = p_project_id and status = 'open';
    v_next_status := case when v_open_count > 0 then 'clarification_required' else 'awaiting_client_review' end;
    if v_next_status <> v_project.status then
      update public.projects set status = v_next_status where id = p_project_id;
    end if;
  end if;

  perform public.append_audit_event(
    p_project_id,
    'answer_submitted',
    'Answer validated',
    case when p_validation_status = 'accepted' then 'Client answer accepted.' else 'Validation: ' || p_validation_status || '.' end,
    jsonb_build_object('questionId', p_question_id, 'validationStatus', p_validation_status)
  );

  return jsonb_build_object(
    'answerId', v_answer_id,
    'followUpQuestionId', v_follow_id,
    'newRequirementCodes', to_jsonb(v_inserted_codes)
  );
end;
$$;

revoke all on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) from public;
grant execute on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Persist one analysis run atomically. Refuses to run twice on the same
--    project, so retries can never duplicate requirements or questions.
-- ---------------------------------------------------------------------------
create or replace function public.apply_analysis_results(
  p_project_id uuid,
  p_requirements jsonb,
  p_gaps jsonb,
  p_questions jsonb,
  p_analysis_context jsonb,
  p_next_status text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_project public.projects%rowtype;
  v_req jsonb;
  v_gap jsonb;
  v_q jsonb;
  v_id uuid;
  v_temp_map jsonb := '{}'::jsonb;
  v_related jsonb;
  v_mapped uuid[];
  v_t text;
  v_req_count integer := 0;
  v_gap_count integer := 0;
  v_q_count integer := 0;
  v_existing integer;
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
  if v_project.status not in ('draft', 'analyzing') then
    raise exception 'ANALYSIS_NOT_RETRYABLE' using errcode = 'P0001';
  end if;
  if p_next_status not in ('clarification_required', 'awaiting_client_review') then
    raise exception 'INVALID_ANALYSIS_STATUS' using errcode = '23514';
  end if;

  select
    (select count(*) from public.requirements where project_id = p_project_id)
    + (select count(*) from public.questions where project_id = p_project_id)
    + (select count(*) from public.project_gaps where project_id = p_project_id)
  into v_existing;
  if v_existing > 0 then
    raise exception 'ANALYSIS_ALREADY_EXISTS' using errcode = 'P0001';
  end if;

  if v_project.status = 'draft' then
    update public.projects set status = 'analyzing' where id = p_project_id;
  end if;

  perform pg_advisory_xact_lock(hashtext('briefly-requirements:' || p_project_id::text));

  for v_req in select * from jsonb_array_elements(coalesce(p_requirements, '[]'::jsonb)) loop
    insert into public.requirements (
      project_id, code, title, description, category, status, evidence,
      source_type, approval_status, priority, confidence
    )
    values (
      p_project_id, v_req->>'code', v_req->>'title', v_req->>'description',
      v_req->>'category', v_req->>'status', coalesce(v_req->>'evidence', ''),
      v_req->>'sourceType', coalesce(v_req->>'approvalStatus', 'pending'),
      v_req->>'priority', nullif(v_req->>'confidence', '')::double precision
    )
    returning id into v_id;
    v_temp_map := v_temp_map || jsonb_build_object(v_req->>'tempId', v_id::text);
    v_req_count := v_req_count + 1;
  end loop;

  for v_gap in select * from jsonb_array_elements(coalesce(p_gaps, '[]'::jsonb)) loop
    v_mapped := array[]::uuid[];
    for v_related in select * from jsonb_array_elements(coalesce(v_gap->'requirement_temp_ids', '[]'::jsonb)) loop
      v_t := v_related #>> '{}';
      if v_temp_map ? v_t then
        v_mapped := array_append(v_mapped, (v_temp_map->>v_t)::uuid);
      end if;
    end loop;
    insert into public.project_gaps (
      project_id, kind, title, description, severity, impact, resolution, requirement_ids, status
    )
    values (
      p_project_id, v_gap->>'kind', v_gap->>'title', v_gap->>'description',
      v_gap->>'severity', coalesce(v_gap->>'impact', ''), coalesce(v_gap->>'resolution', ''),
      v_mapped, 'open'
    );
    v_gap_count := v_gap_count + 1;
  end loop;

  for v_q in select * from jsonb_array_elements(coalesce(p_questions, '[]'::jsonb)) loop
    v_mapped := array[]::uuid[];
    for v_related in select * from jsonb_array_elements(coalesce(v_q->'requirement_temp_ids', '[]'::jsonb)) loop
      v_t := v_related #>> '{}';
      if v_temp_map ? v_t then
        v_mapped := array_append(v_mapped, (v_temp_map->>v_t)::uuid);
      end if;
    end loop;
    insert into public.questions (
      project_id, requirement_id, question, reason, priority, answer_type, options, status
    )
    values (
      p_project_id,
      case when array_length(v_mapped, 1) > 0 then v_mapped[1] else null end,
      v_q->>'question',
      coalesce(v_q->>'reason', ''),
      coalesce(v_q->>'priority', 'medium'),
      coalesce(v_q->>'answerType', 'text'),
      coalesce(v_q->'options', '[]'::jsonb),
      'open'
    );
    v_q_count := v_q_count + 1;
  end loop;

  update public.projects
  set analysis_context = coalesce(p_analysis_context, '{}'::jsonb),
      status = p_next_status
  where id = p_project_id;

  perform public.append_audit_event(
    p_project_id,
    'analysis_completed',
    'Analysis completed',
    v_req_count || ' requirements extracted. ' || v_q_count || ' clarification questions generated.',
    jsonb_build_object('requirements', v_req_count, 'gaps', v_gap_count, 'questions', v_q_count)
  );

  return jsonb_build_object(
    'requirements', v_req_count,
    'gaps', v_gap_count,
    'questions', v_q_count,
    'status', p_next_status
  );
end;
$$;

revoke all on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) from public;
grant execute on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Submit a completed brief for developer review in one transaction.
-- ---------------------------------------------------------------------------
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
  if v_project.status not in ('clarification_required', 'awaiting_client_review', 'ready_for_submission') then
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

  if v_project.status = 'clarification_required' then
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
