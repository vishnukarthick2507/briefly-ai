-- Briefly AI initial schema: user-owned projects and traceable requirements.
create extension if not exists pgcrypto with schema extensions;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null,
  status text not null default 'draft' check (status in ('draft','analyzing','clarification','ready_for_brief','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text not null,
  category text not null default 'other' check (category in ('functional','non_functional','business','constraint','integration','security','performance','usability','other')),
  status text not null check (status in ('confirmed','missing','unclear','assumption')),
  evidence text,
  source_type text not null check (source_type in ('initial_input','client_answer','ai_inference','analyst')),
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected','not_required')),
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  requirement_id uuid references public.requirements(id) on delete set null,
  question text not null,
  reason text,
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  answer_type text not null default 'text' check (answer_type in ('text','single_choice','multi_choice','boolean')),
  options jsonb not null default '[]'::jsonb,
  status text not null default 'open' check (status in ('open','answered','skipped','undecided','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  answer text,
  answer_status text not null check (answer_status in ('answered','skipped','undecided')),
  validation_status text not null default 'pending' check (validation_status in ('pending','accepted','needs_clarification','conflict','undecided')),
  validation_notes text,
  created_at timestamptz not null default now()
);

create table public.briefs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version integer not null check (version > 0),
  content jsonb not null,
  audit_status text not null check (audit_status in ('pass','needs_review','blocked')),
  audit_report jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

create index idx_projects_user on public.projects(user_id);
create index idx_requirements_project on public.requirements(project_id);
create index idx_questions_project on public.questions(project_id);
create index idx_answers_question on public.answers(question_id);
create index idx_briefs_project_version on public.briefs(project_id, version desc);

alter table public.projects enable row level security;
alter table public.requirements enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;
alter table public.briefs enable row level security;

create policy "owners manage their projects" on public.projects
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "owners manage project requirements" on public.requirements
for all to authenticated
using (exists (select 1 from public.projects p where p.id = requirements.project_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.projects p where p.id = requirements.project_id and p.user_id = (select auth.uid())));

create policy "owners manage project questions" on public.questions
for all to authenticated
using (exists (select 1 from public.projects p where p.id = questions.project_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.projects p where p.id = questions.project_id and p.user_id = (select auth.uid())));

create policy "owners manage answers for their projects" on public.answers
for all to authenticated
using (exists (select 1 from public.questions q join public.projects p on p.id = q.project_id where q.id = answers.question_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.questions q join public.projects p on p.id = q.project_id where q.id = answers.question_id and p.user_id = (select auth.uid())));

create policy "owners manage project briefs" on public.briefs
for all to authenticated
using (exists (select 1 from public.projects p where p.id = briefs.project_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.projects p where p.id = briefs.project_id and p.user_id = (select auth.uid())));