-- Security RLS tests (pgTAP).
-- Run with: supabase test db (disposable database only).
--
-- Fixture note: `reset role` restores the SQL role but does NOT clear the
-- JWT claim GUC (`request.jwt.claim.sub`). Test fixtures that write as the
-- connection owner must also clear that claim so auth.uid() is NULL and
-- the trigger guards treat the write as service/SQL tooling.

begin;

select plan(32);

-- ---------------------------------------------------------------------------
-- Test users
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, created_at, updated_at)
values
  ('11111111-1111-1111-1111-111111111111', 'clienta@test.com', '{"full_name":"Client A"}', now(), now()),
  ('22222222-2222-2222-2222-222222222222', 'clientb@test.com', '{"full_name":"Client B"}', now(), now()),
  ('33333333-3333-3333-3333-333333333333', 'dev@test.com', '{"full_name":"Developer"}', now(), now()),
  ('44444444-4444-4444-4444-444444444444', 'admin@test.com', '{"full_name":"Admin"}', now(), now())
on conflict (id) do nothing;

update public.profiles set role = 'developer' where id = '33333333-3333-3333-3333-333333333333';
update public.profiles set role = 'admin' where id = '44444444-4444-4444-4444-444444444444';

insert into public.projects (id, user_id, title, description, status, initial_idea)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Project A', 'desc', 'draft', 'idea')
on conflict (id) do nothing;

insert into public.projects (id, user_id, title, description, status, initial_idea)
values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'Project B', 'desc', 'draft', 'idea')
on conflict (id) do nothing;

update public.projects set status = 'analyzing' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.projects set status = 'awaiting_client_review' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.projects set status = 'ready_for_submission' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.projects set status = 'submitted_for_review' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
-- Developers only reach projects they are assigned to, and clients can only
-- answer a request while the project is waiting for clarification.
update public.projects set assigned_developer_id = '33333333-3333-3333-3333-333333333333' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.projects set status = 'developer_clarification_required' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

insert into public.developer_clarification_requests (id, project_id, requested_by, subject, message, status)
values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'Need info', 'Please clarify', 'open')
on conflict (id) do nothing;

insert into public.developer_notes (id, project_id, author_id, body)
values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'private note')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Test 1: Client A cannot read Client B's project
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select is(
  (select count(*) from public.projects where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')::int,
  0,
  'Client A cannot read Client B project'
);

-- ---------------------------------------------------------------------------
-- Test 2: Client cannot update clarification requests directly
-- RLS has no UPDATE policy for clients, so the statement affects 0 rows.
-- ---------------------------------------------------------------------------
update public.developer_clarification_requests
set message = 'hacked'
where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

select is(
  (select message from public.developer_clarification_requests where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  'Please clarify',
  'Client cannot update clarification request directly'
);

-- ---------------------------------------------------------------------------
-- Test 3: Client can submit a valid clarification response
-- ---------------------------------------------------------------------------
select lives_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'my response')$$,
  'Client can submit valid clarification response'
);

-- ---------------------------------------------------------------------------
-- Test 4: Request is now responded
-- ---------------------------------------------------------------------------
select is(
  (select status from public.developer_clarification_requests where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  'responded',
  'Clarification request marked responded after response'
);

-- ---------------------------------------------------------------------------
-- Test 5: Invalid response ownership is rejected
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'open', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
delete from public.clarification_responses where request_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select throws_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'spoofed')$$,
  null,
  null,
  'Invalid response ownership is rejected'
);

-- ---------------------------------------------------------------------------
-- Test 6: Developer can update accessible clarification request
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);

select lives_ok(
  $$update public.developer_clarification_requests set status = 'closed' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  'Developer can update accessible clarification request'
);

-- Reset to open.
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'open', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

-- ---------------------------------------------------------------------------
-- Test 7: Developer cannot change project assignment
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);

select throws_ok(
  $$update public.projects set assigned_developer_id = null where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  '42501',
  null,
  'Developer cannot change project assignment'
);

-- ---------------------------------------------------------------------------
-- Test 8: Admin can assign non-handover project (Project B is draft)
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);

select lives_ok(
  $$update public.projects set assigned_developer_id = '33333333-3333-3333-3333-333333333333', assigned_at = now() where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  'Admin can assign non-handover project'
);

-- ---------------------------------------------------------------------------
-- Test 9: Admin cannot modify other fields on non-handover project
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.projects set title = 'Hacked' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  '42501',
  null,
  'Admin cannot modify other fields on non-handover project'
);

-- ---------------------------------------------------------------------------
-- Test 10: Client cannot change profile email or role
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select throws_ok(
  $$update public.profiles set email = 'hacked@test.com' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'Client cannot change profile email'
);
select throws_ok(
  $$update public.profiles set role = 'admin' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'Client cannot change profile role'
);

-- ---------------------------------------------------------------------------
-- Test 11: Client cannot access developer notes
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from public.developer_notes where project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int,
  0,
  'Client cannot access developer notes'
);

-- ---------------------------------------------------------------------------
-- Test 12: Reject response for closed request
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'closed', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select throws_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'late response')$$,
  null,
  null,
  'Response for closed request is rejected'
);

-- ---------------------------------------------------------------------------
-- Test 13: Reject response for missing request
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'missing')$$,
  null,
  null,
  'Response for missing request is rejected'
);

-- ---------------------------------------------------------------------------
-- Test 14: Reject response with project mismatch
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'open', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select throws_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'mismatch')$$,
  null,
  null,
  'Response with project mismatch is rejected'
);

-- ---------------------------------------------------------------------------
-- Test 15: Reject response for already-responded request
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'open', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
delete from public.clarification_responses where request_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select lives_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'first response')$$,
  'First response succeeds'
);

-- Now a second response should be rejected.
select throws_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'second response')$$,
  null,
  null,
  'Second response for already-responded request is rejected'
);

-- ---------------------------------------------------------------------------
-- Test 16: Developer cannot change clarification request message
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'open', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);

select throws_ok(
  $$update public.developer_clarification_requests set message = 'changed' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  '42501',
  null,
  'Developer cannot change clarification request message'
);

-- ---------------------------------------------------------------------------
-- Test 17: Developer cannot change clarification request subject
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.developer_clarification_requests set subject = 'changed' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  '42501',
  null,
  'Developer cannot change clarification request subject'
);

-- ---------------------------------------------------------------------------
-- Test 18: Developer cannot change clarification request project_id
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.developer_clarification_requests set project_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  '42501',
  null,
  'Developer cannot change clarification request project_id'
);

-- ---------------------------------------------------------------------------
-- Test 19: Developer cannot change clarification request requested_by
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.developer_clarification_requests set requested_by = '44444444-4444-4444-4444-444444444444' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  '42501',
  null,
  'Developer cannot change clarification request requested_by'
);

-- ---------------------------------------------------------------------------
-- Test 20: Admin cannot change protected clarification request field
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);

select throws_ok(
  $$update public.developer_clarification_requests set message = 'admin-changed' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  '42501',
  null,
  'Admin cannot change protected clarification request field'
);

-- ---------------------------------------------------------------------------
-- Test 21: Developer can change only status/responded_at
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);

select lives_ok(
  $$update public.developer_clarification_requests set status = 'closed', responded_at = now() where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  'Developer can change status and responded_at'
);

-- ---------------------------------------------------------------------------
-- Test 22: Trigger-scoped flag cannot authorize unrelated update
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'open', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
select set_config('briefly.mark_responded', '1', true);

select throws_ok(
  $$update public.developer_clarification_requests set message = 'flag-bypass' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  '42501',
  null,
  'Trigger-scoped flag cannot authorize unrelated update'
);

-- reset flag
select set_config('briefly.mark_responded', '', true);

-- ---------------------------------------------------------------------------
-- Test 23: Admin assignment cannot modify project status (Project B draft)
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);

select throws_ok(
  $$update public.projects set assigned_developer_id = '33333333-3333-3333-3333-333333333333', status = 'analyzing' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  '42501',
  null,
  'Admin assignment cannot modify project status'
);

-- ---------------------------------------------------------------------------
-- Test 24: Admin assignment cannot modify project description
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.projects set assigned_developer_id = '33333333-3333-3333-3333-333333333333', description = 'changed' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  '42501',
  null,
  'Admin assignment cannot modify project description'
);

-- ---------------------------------------------------------------------------
-- Test 25: Two responses cannot respond to the same request
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'open', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
delete from public.clarification_responses where request_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select lives_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'first')$$,
  'First response succeeds'
);
select throws_ok(
  $$insert into public.clarification_responses (request_id, project_id, responded_by, message)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'second')$$,
  null,
  null,
  'Second response for same request is rejected'
);

-- ---------------------------------------------------------------------------
-- Test 26: Developer cannot change client-authored business_domain
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.developer_clarification_requests set status = 'open', responded_at = null where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);

select throws_ok(
  $$update public.projects set business_domain = 'changed' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  '42501',
  null,
  'Developer cannot change business_domain'
);

-- ---------------------------------------------------------------------------
-- Test 27: Developer cannot change client-authored constraints
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.projects set constraints = 'changed' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  '42501',
  null,
  'Developer cannot change constraints'
);

-- ---------------------------------------------------------------------------
-- Test 28: Admin cannot change client-authored business_domain on non-handover
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);

select throws_ok(
  $$update public.projects set assigned_developer_id = '33333333-3333-3333-3333-333333333333', business_domain = 'changed' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  '42501',
  null,
  'Admin cannot change business_domain on non-handover'
);

-- ---------------------------------------------------------------------------
-- Test 29: Admin cannot change client-authored constraints on non-handover
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.projects set assigned_developer_id = '33333333-3333-3333-3333-333333333333', constraints = 'changed' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  '42501',
  null,
  'Admin cannot change constraints on non-handover'
);

-- ---------------------------------------------------------------------------
-- Concurrency test (manual, two sessions) — not expressible in single pgTAP tx
-- Session 1: BEGIN; SELECT ... FROM developer_clarification_requests WHERE id=... FOR UPDATE;
-- Session 2: BEGIN; INSERT INTO clarification_responses (...) ...;  -- blocks until Session 1 commits/rolls back
-- Session 1: COMMIT;
-- Session 2: should raise CLARIFICATION_REQUEST_NOT_OPEN (or PROJECT_MISMATCH) if request already responded.
-- Verify no duplicate responses and request status is 'responded' with one row in clarification_responses.
-- ---------------------------------------------------------------------------

select * from finish();

rollback;
