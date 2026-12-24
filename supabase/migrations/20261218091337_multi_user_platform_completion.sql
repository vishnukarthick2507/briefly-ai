create table if not exists public.project_gaps (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 kind text not null check (kind in ('missing_information','ambiguity','contradiction','dependency','risk')),
 title text not null, description text not null,
 severity text not null check (severity in ('critical','high','medium','low')),
 impact text not null default '', resolution text not null default '',
 requirement_ids uuid[] not null default '{}',
 status text not null default 'open' check (status in ('open','resolved')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_project_gaps_project on public.project_gaps(project_id);
drop trigger if exists project_gaps_touch_updated_at on public.project_gaps;
create trigger project_gaps_touch_updated_at before update on public.project_gaps
for each row execute function public.touch_updated_at();
alter table public.project_gaps enable row level security;
drop policy if exists "project gaps select accessible" on public.project_gaps;
drop policy if exists "project gaps insert editor" on public.project_gaps;
drop policy if exists "project gaps update editor" on public.project_gaps;
drop policy if exists "project gaps delete editor" on public.project_gaps;
create policy "project gaps select accessible" on public.project_gaps for select to authenticated using ((select public.has_project_access(project_id)));
create policy "project gaps insert editor" on public.project_gaps for insert to authenticated with check ((select public.can_edit_project(project_id)));
create policy "project gaps update editor" on public.project_gaps for update to authenticated using ((select public.can_edit_project(project_id))) with check ((select public.can_edit_project(project_id)));
create policy "project gaps delete editor" on public.project_gaps for delete to authenticated using ((select public.can_edit_project(project_id)));
alter table public.project_submissions add column if not exists submitted_by_name text;
alter table public.developer_clarification_requests add column if not exists requested_by_name text;
alter table public.clarification_responses add column if not exists responded_by_name text;;
