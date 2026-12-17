# Database Schema — MVP

## Design rules
Use PostgreSQL UUID primary keys. Preserve evidence and answer history. Classification and approval are separate. Server application owns writes.

## Tables
### projects
- id UUID primary key
- title TEXT not null
- description TEXT not null
- status: draft, analyzing, clarification, ready_for_brief, completed
- created_at, updated_at TIMESTAMPTZ

### requirements
- id UUID primary key; project_id UUID FK projects(id)
- title, description TEXT
- category: functional, non_functional, business, constraint, integration, security, performance, usability, other
- status: confirmed, missing, unclear, assumption
- evidence TEXT; source_type: initial_input, client_answer, ai_inference, analyst
- approval_status: pending, approved, rejected, not_required
- priority: high, medium, low; created_at, updated_at TIMESTAMPTZ

### questions
- id UUID primary key; project_id UUID FK projects(id)
- requirement_id UUID nullable FK requirements(id)
- question, reason TEXT; priority: high, medium, low
- answer_type: text, single_choice, multi_choice, boolean
- options JSONB default []; status: open, answered, skipped, undecided, resolved
- created_at, updated_at TIMESTAMPTZ

### answers
- id UUID primary key; question_id UUID FK questions(id)
- answer TEXT nullable; answer_status: answered, skipped, undecided
- validation_status: pending, accepted, needs_clarification, conflict, undecided
- validation_notes TEXT nullable; created_at TIMESTAMPTZ
Answers are append-only for the MVP; retain prior answers when a client changes a decision.

### briefs
- id UUID primary key; project_id UUID FK projects(id)
- version INTEGER; content JSONB; audit_status: pass, needs_review, blocked
- audit_report JSONB; created_at TIMESTAMPTZ
- unique(project_id, version)

## Starter SQL
```sql
create extension if not exists pgcrypto;

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  status text not null default 'draft' check (status in ('draft','analyzing','clarification','ready_for_brief','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists requirements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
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

create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  requirement_id uuid references requirements(id) on delete set null,
  question text not null,
  reason text,
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  answer_type text not null default 'text' check (answer_type in ('text','single_choice','multi_choice','boolean')),
  options jsonb not null default '[]'::jsonb,
  status text not null default 'open' check (status in ('open','answered','skipped','undecided','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references questions(id) on delete cascade,
  answer text,
  answer_status text not null check (answer_status in ('answered','skipped','undecided')),
  validation_status text not null default 'pending' check (validation_status in ('pending','accepted','needs_clarification','conflict','undecided')),
  validation_notes text,
  created_at timestamptz not null default now()
);

create table if not exists briefs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  version integer not null check (version > 0),
  content jsonb not null,
  audit_status text not null check (audit_status in ('pass','needs_review','blocked')),
  audit_report jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

create index if not exists idx_requirements_project on requirements(project_id);
create index if not exists idx_questions_project on questions(project_id);
create index if not exists idx_answers_question on answers(question_id);
create index if not exists idx_briefs_project_version on briefs(project_id, version desc);
```

## Security notes
This is a hackathon schema, not a production multi-tenant design. If using service-role access, enforce project access in server code. Enable RLS before allowing browser database access. Do not expose the service-role key. Add agent execution tracing or requirement history only if time allows.