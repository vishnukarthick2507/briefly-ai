-- Briefly AI — fix owner analysis status transitions.
--
-- Root cause: enforce_project_status_transition() checked the actor's global
-- role first. A project owner whose role is "admin" or "developer" could not
-- run the client lifecycle (for example draft -> analyzing). The update failed
-- with FORBIDDEN_STATUS_TRANSITION and the draft stayed without analysis.
--
-- Fix: a project owner/editor (can_edit_project) may use the client lifecycle
-- transitions regardless of global role. Developer/admin staff transitions are
-- still limited to the existing handover transitions. An admin or developer who
-- is not a project member still cannot change another user's draft.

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

  -- The project owner/editor controls the client lifecycle, even when that
  -- person's global role is admin or developer.
  if public.can_edit_project(old.id) then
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

  -- Reviewers and admins keep their existing handover-only transitions.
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
  end if;

  if not v_allowed then
    raise exception 'FORBIDDEN_STATUS_TRANSITION: %', v_pair using errcode = '42501';
  end if;

  return new;
end;
$$;

-- The previous guard also treated an admin/developer project owner as staff
-- and raised ADMIN_ASSIGNMENT_ONLY_ON_NON_HANDOVER on draft content changes.
-- Project owners/editors in an editable status now use the client edit rules.
create or replace function public.guard_project_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_owner_editable boolean;
begin
  if v_actor is null then
    return new;
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'PROJECT_OWNER_IMMUTABLE' using errcode = '42501';
  end if;

  v_role := public.current_app_role();
  v_owner_editable := public.can_edit_project(old.id) and old.status in (
    'draft','analyzing','clarification_required','awaiting_client_review',
    'ready_for_submission','developer_clarification_required','rejected'
  );

  if v_role in ('developer','admin') and not v_owner_editable then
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
