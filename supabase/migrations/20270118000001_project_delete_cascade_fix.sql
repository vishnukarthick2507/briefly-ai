-- Briefly AI — allow authorized project-owner deletion to cascade cleanly.
--
-- The owner delete policy (20270116000000_project_owner_delete.sql) allows
-- deletion in editable statuses such as rejected and
-- developer_clarification_required. Those projects can already have a
-- submission and a submitted brief. Deleting the project cascades to those
-- rows, but guard_project_submission_mutation() raised SUBMISSIONS_IMMUTABLE
-- on every delete and guard_brief_mutation() raised IMMUTABLE_SUBMITTED_BRIEF /
-- PROJECT_FROZEN, so the authorized delete failed.
--
-- Fix: when a child row is deleted as part of a project deletion, its parent
-- project row is already gone (the FK cascade runs after the parent DELETE).
-- Allow that cascade only. Direct deletes and ordinary updates still hit the
-- original guards. The project delete itself is still restricted by the RLS
-- policy "projects delete editable owner" (owner role + editable status).
-- The submission->brief FK becomes ON DELETE CASCADE so cascade order cannot
-- hit a RESTRICT error; the brief guard still blocks direct brief deletion
-- while the project and submission exist.

create or replace function public.guard_project_submission_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- Direct deletes stay blocked. Cascade deletes from an authorized project
    -- delete remove the parent project first, so allow child cleanup then.
    if exists (select 1 from public.projects p where p.id = old.project_id) then
      raise exception 'SUBMISSIONS_IMMUTABLE' using errcode = '42501';
    end if;
    return old;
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

create or replace function public.guard_brief_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    -- If the parent project is being deleted (authorized project delete
    -- cascade), allow the dependent brief to be removed. Direct changes while
    -- the project still exists keep the original immutability checks.
    if exists (select 1 from public.projects p where p.id = old.project_id) then
      if exists (
        select 1 from public.project_submissions where brief_id = old.id
      ) then
        raise exception 'IMMUTABLE_SUBMITTED_BRIEF' using errcode = '42501';
      end if;
      if exists (
        select 1 from public.projects p
        where p.id = old.project_id
          and p.status in ('submitted_for_review','accepted','in_development','completed','archived')
      ) then
        raise exception 'PROJECT_FROZEN' using errcode = '42501';
      end if;
    end if;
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

alter table public.project_submissions
  drop constraint if exists project_submissions_brief_id_fkey;
alter table public.project_submissions
  add constraint project_submissions_brief_id_fkey
  foreign key (brief_id) references public.briefs(id) on delete cascade;
