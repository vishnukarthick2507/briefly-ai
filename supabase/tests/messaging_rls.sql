-- Messaging and notification access tests (pgTAP).
-- Run with: supabase test db (disposable database only).
begin;

select plan(10);

insert into auth.users (id, email, raw_user_meta_data, created_at, updated_at)
values
  ('11111111-1111-1111-1111-111111111111', 'clienta@test.com', '{"full_name":"Client A"}', now(), now()),
  ('22222222-2222-2222-2222-222222222222', 'clientb@test.com', '{"full_name":"Client B"}', now(), now()),
  ('33333333-3333-3333-3333-333333333333', 'dev@test.com', '{"full_name":"Developer"}', now(), now()),
  ('44444444-4444-4444-4444-444444444444', 'admin@test.com', '{"full_name":"Admin"}', now(), now());

update public.profiles set role = 'developer' where id = '33333333-3333-3333-3333-333333333333';
update public.profiles set role = 'admin' where id = '44444444-4444-4444-4444-444444444444';

insert into public.projects (id, user_id, title, description, status, initial_idea, assigned_developer_id)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Project A', 'desc', 'draft', 'idea', '33333333-3333-3333-3333-333333333333'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'Project B', 'desc', 'draft', 'idea', null);

-- Developers gain access only once a project has been handed over.
update public.projects set status = 'analyzing' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.projects set status = 'awaiting_client_review' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.projects set status = 'ready_for_submission' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.projects set status = 'submitted_for_review' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

insert into public.project_messages (project_id, sender_id, role, content)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'client', 'hello from A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'client', 'hello from B');

insert into public.internal_team_messages (project_id, sender_id, recipient_role, content)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'developer', 'team only');

set local role authenticated;

-- Client A
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select is((select count(*) from public.project_messages)::int, 1, 'Client reads only their own conversation');
select is((select count(*) from public.internal_team_messages)::int, 0, 'Client cannot read internal team messages');
select lives_ok(
  $$insert into public.project_messages (project_id, sender_id, role, content) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'client', 'second')$$,
  'Client can post in their own project');
select throws_ok(
  $$insert into public.project_messages (project_id, sender_id, role, content) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'client', 'intrusion')$$,
  '42501', null, 'Client cannot post in another client''s project');
select throws_ok(
  $$insert into public.project_messages (project_id, sender_id, role, content) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'admin', 'spoof')$$,
  '42501', null, 'Client cannot post as an administrator');

-- Developer assigned to Project A only
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
select is((select count(*) from public.project_messages where project_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')::int, 0,
  'Developer cannot read conversations of unassigned projects');
select is((select count(*) from public.internal_team_messages)::int, 1, 'Assigned developer reads internal messages');

-- Administrator
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);
select is((select count(distinct project_id) from public.project_messages
  where project_id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'))::int, 2, 'Administrator reads every conversation');
select lives_ok(
  $$insert into public.project_messages (project_id, sender_id, role, content) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444444', 'admin', 'hello')$$,
  'Administrator can post as themselves');

reset role;
set local role anon;
select is((select count(*) from public.project_messages)::int, 0, 'Visitors without a session read nothing');

reset role;
select * from finish();
rollback;
