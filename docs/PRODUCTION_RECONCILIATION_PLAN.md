# Briefly AI — Production Compatibility and Hackathon Deployment Plan

Prepared on branch `fix/complete-qa-verification` (local commit after `a2b9f3a`).
Production project: `krrtxlmtxzgakmsxttii` (`https://briefly-ai-workspace.vercel.app`).

No production SQL was executed. No push, merge or deploy was done.
Production inspection was read-only only. All fixes were tested on the local
Supabase stack and on an isolated local replica of the production schema.

## 1. Status

| Area | Status |
| --- | --- |
| Local code, migrations and tests | Ready. All checks pass. |
| Production schema reconciliation | Prepared and dry-run on an isolated replica. Not applied. |
| Hosted `/api/projects` 500 | Root cause found and reproduced. Needs the privilege migration in production. |
| Hosted registration | Code supports it. Hosted `Confirm email` must be turned off. |
| Hosted admin | Script verified locally. Production has no admin yet. |
| Project deletion fix | New migration and integration tests pass locally. Not applied to production. |
| Gemini / Resend env | Prepared and verified for missing-key behavior. Hosted values not set here. |
| Hosted smoke tests | Not run. Blocked by approval and hosted changes. |

## 2. Production schema comparison

Source: read-only query of production, local migrations, archived migrations,
and an isolated local replica of production. Full migration history and schema
objects were compared. No production data was read beyond schema metadata.

### Migration history

- Production recorded 2 migrations:
  - `20261217000000_initial_schema`
  - `20261218000000_multi_user_platform`
- Local repo has 26 migration files.
- Archived folder has 7 legacy files. Production schema matches the archived
  `20261217000000_initial_schema.sql` and
  `20261218000000_multi_user_platform.sql`.
- The local file `20261218091230_initial_schema.sql` is the consolidated
  baseline for the archived schema pair. Its SQL fails on production with
  `relation "projects" already exists` because the objects already exist.
- All other local migration files (25, including the 2 new files) apply cleanly
  in order on top of the production baseline.
- Staging migration history was inspected read-only. It has 22 history rows with
  duplicate or old version entries. It misses local versions
  `20261224000005`–`20261224000007`, `20270115000000`–`20270115000002`,
  `20270116000000`, and the 2 new files. Staging is not the app deployment
  database and is not a migration source. It was not changed.
- Do not apply files from `supabase/migrations-archive/`.

### Schema differences (production before reconciliation)

| Object | Production | Local target | Difference |
| --- | --- | --- | --- |
| Tables | 15 | 20 | 5 missing: `email_notifications`, `internal_team_messages`, `message_read_state`, `notifications`, `project_messages` |
| Columns | 154 | 201 | 47 missing, including `profiles.phone`, `profiles.company`, `project_submissions.snapshot`, `project_submissions.submission_version`, and columns of the 5 new tables |
| Functions | 20 | 32 | 12 missing: `admin_set_user_role`, `apply_analysis_results`, `apply_answer_effects`, `can_edit_project_content`, `create_brief_version`, `guard_brief_mutation`, `guard_project_submission_mutation`, `mark_clarification_request_responded`, `request_project_clarification`, `respond_project_clarification`, `review_project_submission`, `submit_project_for_review` |
| Triggers | 13 | 17 | 4 missing: `briefs.briefs_guard_mutation`, `clarification_responses.clarification_responses_mark_request`, `email_notifications.email_notifications_touch_updated_at`, `project_submissions.project_submissions_immutable` |
| RLS policies | 44 | 55 | 5 stale production-only policies, 16 missing local policies, 20 changed definitions |
| Constraints | 75 | 102 | 27 missing. `project_submissions_brief_id_fkey` is `ON DELETE RESTRICT` instead of `ON DELETE CASCADE` |
| Indexes | 37 | 58 | 21 missing |
| RLS enabled | 15 tables | 20 tables | 5 new tables are missing |
| Table privileges | no API DML grants | API DML grants | All 15 public tables lack SELECT, INSERT, UPDATE and DELETE for `anon`, `authenticated` and `service_role` (45 table-role rows). Production defaults for role `postgres` give only TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| Function privileges | anon can execute `append_audit_event` and `record_ai_execution` | revoked | Pending migrations revoke these grants. `service_role` also lacks execute on 11 RPCs until the new privilege migration runs |
| Default privileges | restricted | local Supabase standard | Production defaults for role `postgres` in `public` lack DML on tables, sequence use and function execute for API roles |

Stale production-only policies that pending migrations remove or replace:

- `developer_clarification_requests.clarification requests update`
- `profiles.profiles update own name`
- `project_submissions.submissions insert editor`
- `project_submissions.submissions update developer`
- `projects.projects delete draft owner`

### Dry-run evidence

- Isolated replica `recon_prod` was built from the archived production baseline.
- Production-like privilege revokes were applied before the pending migrations.
- All 25 pending local migration files applied with `psql -1 -v ON_ERROR_STOP=1`.
- Failure count: 0.
- After applying the 2 new migrations, the replica matched local for tables,
  columns, functions, triggers, policies, constraints, indexes, RLS, table
  privileges and function privileges (all diff counts 0).
- Default privileges now grant future API DML and function execute as intended.
  They do not grant TRUNCATE. Local Supabase has extra admin-role defaults that
  production does not need.
- Existing production records were never modified or deleted.

## 3. Migration reconciliation plan

### Rules

- Get explicit approval before any production SQL.
- Do not run `supabase db push`.
- Do not reset production.
- Do not drop or recreate production tables.
- Apply one migration file in one transaction. Stop on the first error.
- Keep existing production records.
- Record each applied version in `supabase_migrations.schema_migrations`.
- Use a short maintenance window for the cutover.

### Step 0 — Backup

1. Take a Supabase backup or note the restore point (PITR) before any change.
2. Optionally run `pg_dump` for schema and data to a safe location.
3. Confirm the backup can be restored before continuing.

### Step 1 — Baseline bookkeeping (no SQL execution)

Mark the local consolidated baseline as applied without running its SQL.

Recommended (after approval, with a linked project and DB password):

```bash
npx supabase migration repair --status applied 20261218091230
```

Alternative through the SQL editor (check table columns first):

```sql
insert into supabase_migrations.schema_migrations (version, name)
values ('20261218091230', 'initial_schema')
on conflict (version) do nothing;
```

Leave the 2 old history rows in place. Do not delete or rewrite them.
Do not execute `supabase/migrations/20261218091230_initial_schema.sql`.

### Step 2 — Apply pending migrations in order

Apply with a direct/pooler session connection and `psql -1`. Do not paste all
files as one script.

```bash
psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 -f supabase/migrations/<file>.sql
```

After each successful file, record the version. Either use
`npx supabase migration repair --status applied <version>` or insert a row into
`supabase_migrations.schema_migrations` with the matching `version` and `name`.
If a file fails, its transaction rolls back. Stop, inspect the error, and fix
forward before continuing.

Ordered list:

| # | Migration file | Purpose |
| --- | --- | --- |
| 1 | `20261218091257_multi_user_platform.sql` | Multi-user platform migration on baseline |
| 2 | `20261218091337_multi_user_platform_completion.sql` | Complete multi-user schema objects |
| 3 | `20261218091358_security_hardening.sql` | Security hardening |
| 4 | `20261218091401_security_corrections.sql` | Security corrections |
| 5 | `20261221000000_workflow_integrity.sql` | Workflow integrity constraints and helpers |
| 6 | `20261221000001_submit_resubmission_states.sql` | Submission and resubmission states |
| 7 | `20261221172337_restore_missing_staging_policies.sql` | Missing RLS policies |
| 8 | `20261222000000_production_readiness.sql` | Submission and brief guards, review RPCs, role management RPC, timestamps |
| 9 | `20261223000000_submission_insert_hardening.sql` | RPC-only submission inserts, drops direct insert policies |
| 10 | `20261223000001_audit_events_internal_notes.sql` | Internal notes audit field and policies |
| 11 | `20261224000000_function_correct_privilege.sql` | Function privilege correction |
| 12 | `20261224000001_submit_resubmission_fix.sql` | Submission resubmission fix |
| 13 | `20261224000002_revoke_public_from_core_workflow_rpcs.sql` | Revoke public/anon execute from core workflow RPCs |
| 14 | `20261224000003_revoke_authenticated_from_trigger_function.sql` | Revoke authenticated execute from trigger helper |
| 15 | `20261224000005_add_phone_and_company_to_profiles.sql` | Add `profiles.phone` and `profiles.company` |
| 16 | `20261224000006_update_handle_new_user_trigger.sql` | New-user trigger fills phone and company from signup metadata |
| 17 | `20261224000007_update_profile_rls_policies.sql` | Profile RLS policies |
| 18 | `20270115000000_project_messages.sql` | Project message and internal message tables |
| 19 | `20270115000001_message_rls_policies.sql` | Message RLS policies |
| 20 | `20270115000002_notifications_table.sql` | Notifications and email notification records |
| 21 | `20270116000000_project_owner_delete.sql` | Owner project delete policy |
| 22 | `20270117000000_notification_policy_fixes.sql` | Admin-only notification policy fixes |
| 23 | `20270117000001_message_policy_fixes.sql` | Message policy fixes |
| 24 | `20270118000000_production_table_privileges.sql` | New: restore API table/sequence/function privileges and default privileges. No TRUNCATE grant |
| 25 | `20270118000001_project_delete_cascade_fix.sql` | New: allow authorized project deletion to cascade through immutable submission/brief guards. Changes brief FK to `ON DELETE CASCADE` |

Do not insert the new privilege migration as one big grant in the dashboard by
hand if there is any doubt. Run the file as written so future tables get API
DML grants and new functions get execute grants without TRUNCATE.

### Step 3 — Verify production schema

Run after all files succeed:

```sql
-- Counts should match the local target.
select count(*) from information_schema.tables where table_schema = 'public'; -- 20
select count(*) from information_schema.columns where table_schema = 'public'; -- 201
select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'; -- 32
select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal; -- 17
select count(*) from pg_policies where schemaname = 'public'; -- 55
select count(*) from pg_constraint c join pg_namespace n on n.oid = c.connamespace where n.nspname = 'public'; -- 102

-- API privileges must exist, RLS still applies.
select has_table_privilege('anon', 'public.projects', 'select'),
       has_table_privilege('authenticated', 'public.projects', 'select'),
       has_table_privilege('service_role', 'public.projects', 'select'),
       has_table_privilege('authenticated', 'public.projects', 'truncate');
       -- expected: true, true, true, false

-- Cascade fix is present.
select pg_get_constraintdef(oid) from pg_constraint
where conname = 'project_submissions_brief_id_fkey';
-- expected: FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE

-- History: 2 old rows + baseline + 25 applied = 28 rows.
select count(*) from supabase_migrations.schema_migrations; -- 28
```

Then test on a synthetic account: login, `GET /api/projects` returns 200, and
the owner can delete a draft project.

### Rollback considerations

- Primary rollback is restore from the Step 0 backup or PITR. This preserves
  existing production records.
- A failed migration file rolls back automatically because it runs in one
  transaction. Fix the cause and continue in order.
- Baseline bookkeeping rollback: remove only the `20261218091230` history row.
  This changes no schema.
- `20270118000000_production_table_privileges.sql` rollback: the API returns to
  `permission denied` and `/api/projects` returns 500 again. Do not revoke these
  grants unless you are also restoring the backup. The forward path is safe.
- `20270118000001_project_delete_cascade_fix.sql` rollback: restore the old
  trigger function bodies from `20261222000000_production_readiness.sql` and
  change the brief FK back to `ON DELETE RESTRICT`. This breaks owner deletion
  for projects that already have submissions. Use only if the new fix fails.
- All pending files were tested together on the replica. If a later file fails,
  earlier committed files stay applied. Continue forward after a fix; restore
  backup only when forward repair is not safe.
- App rollback: keep the previous Vercel deployment ready. Do not deploy the app
  before the database migration succeeds.

## 4. API and authentication fixes

### `/api/projects` HTTP 500

Root cause: production `public` tables had no DML grants for `anon`,
`authenticated` or `service_role`. PostgREST returned
`permission denied for table projects`. RLS policies were present but unusable
without table grants. Auth login still worked because it uses the `auth` schema.
Profile reads failed and the server fell back to default values.

Code changes (small and targeted):

- `src/app/api/projects/route.ts`: GET now logs through
  `dbError("projects.list", error)` instead of throwing a raw error.
- `src/lib/server/project-repo.ts`: child-table load errors log a label,
  error code and short message before returning the same generic API error.
- Client responses still do not expose SQL messages, keys or internals.
- Migration `20270118000000_production_table_privileges.sql` is the root fix.

Reproduction on local DB with production-like revokes (no API DML grants):

| Step | Result |
| --- | --- |
| Login with synthetic user | `POST /api/auth/login` 200, role `client` |
| `GET /api/projects` before fix | 500, `INTERNAL_ERROR`, server log `{"scope":"api","context":"projects.list","error":"permission denied for table projects"}` |
| Apply `20270118000000_production_table_privileges.sql` via psql | exit 0 |
| `GET /api/projects` after fix | 200, `success: true`, 1 project returned |
| `GET /api/auth/session` after fix | 200, correct profile name |
| Synthetic test data cleanup | done; local DB clean |

The same code path was then tested against the isolated replica matching the
proposed production schema.

### Hackathon registration

Local behavior (already correct, no auth code rewrite):

- `supabase/config.toml` has `enable_confirmations = false`.
- Signup returns 201. With auto-confirm, a session is returned and the profile
  is created.
- Profile stores `full_name`, `email`, `phone`, `company`, role `client`.
- Same email and password can log in again. Sessions use cookies and survive
  refresh.
- Duplicate email returns a generic 400 message:
  `We could not create that account. Try signing in instead.`
- Password validation and RLS were not weakened.

Hosted Supabase configuration steps (exact, requires approval/access):

1. Open Supabase Dashboard for project `krrtxlmtxzgakmsxttii`.
2. Go to **Authentication → Sign In / Providers → Email**.
3. Keep **Enable Email provider** on.
4. Turn **Confirm email** OFF and save.
   This is the equivalent of `mailer_autoconfirm = true`. It is required for
   hackathon registration without email verification. No signup email is sent
   when confirmations are off.
5. Keep password requirements and email signup enabled. Do not disable RLS.
6. Go to **Authentication → URL Configuration**.
   Set Site URL to `https://briefly-ai-workspace.vercel.app`.
   Add redirect URLs `https://briefly-ai-workspace.vercel.app/**` and
   `https://briefly-ai-workspace.vercel.app/auth/callback`.
7. Optional for password reset only: configure custom SMTP under
   Authentication email settings. The app's Resend key is not Supabase Auth
   SMTP. Without SMTP, signup with confirmations off still works, but password
   reset emails may be rate-limited or unavailable.
8. Hosted rate limits apply. Earlier tests hit 429 on `@example.com` and rejected
   `.test` addresses. Use a real inbox for smoke tests after the change.

Do not weaken password length or complexity rules. Do not disable RLS.

## 5. Admin account provisioning

Script: `supabase/provision_first_admin.sql`.

Security properties:

- Requires no existing admin. A second run fails with `ADMIN_ALREADY_EXISTS`.
- Uses an existing or new Supabase Auth user with a profile (sign up first).
- Requires a confirmed email in `auth.users.email_confirmed_at`. With
  hackathon confirmations off, signup confirms the user at once.
- Updates `profiles.role = 'admin'` and inserts a `role_changed` audit row.
- Runs as the database owner / SQL editor role, not from a browser.
- Regular customers cannot self-promote:
  - Direct `profiles.update({ role: 'admin' })` is blocked by
    `FORBIDDEN_ROLE_CHANGE`.
  - `admin_set_user_role` RPC is blocked with `FORBIDDEN`.
- The server admin route `/api/admin/users/[id]/role` uses `requireAdmin` and
  the RPC. The RPC rejects non-admins, blocks changing your own role, and
  protects the last admin.
- Never write passwords in SQL or chat. Never expose the service-role key to
  the browser or client bundles. Do not promote a real account without approval.

Local verification with synthetic accounts:

| Check | Result |
| --- | --- |
| Admins before run | 0 |
| Customer self-update to admin | blocked: `FORBIDDEN_ROLE_CHANGE` |
| Customer calls `admin_set_user_role` | blocked: `FORBIDDEN` |
| Run script with target email | exit 0; `SUCCESS: User ... promoted to admin`; profile role `admin` |
| Run script again with another user | blocked: `ADMIN_ALREADY_EXISTS` |
| New admin calls `admin_set_user_role` (promote then demote) | success; `changed: true`; 2 `role_changed` audit rows |
| Non-admin calls RPC after promotion | blocked: `FORBIDDEN` |
| Cleanup | synthetic users and admin removed; 0 remaining |

Hosted procedure (after approval and migrations):

1. Ask the intended admin to sign up through the hosted app, or create a
   confirmed user in Authentication → Users. Make sure a `profiles` row exists
   with role `client`.
2. In Supabase Dashboard → SQL Editor, copy `supabase/provision_first_admin.sql`.
3. Replace the target email placeholder in the `v_email` line with the exact
   email. If the editor has replace-all, use it once.
4. Run the script. Confirm the `SUCCESS: User ... promoted to admin` notice and
   the returned profile row with role `admin`.
5. Verify the admin can log in, open `/admin`, and use `/api/admin/*`.
6. Verify a normal customer gets refused on `/admin` and admin APIs.

For later admins, use the admin UI or `PATCH /api/admin/users/[id]/role` as an
existing admin. Do not re-run the bootstrap script.

## 6. Project deletion fix

Conflict found:

- `guard_project_submission_mutation()` raised `SUBMISSIONS_IMMUTABLE` on every
  delete of a submission.
- `guard_brief_mutation()` raised `IMMUTABLE_SUBMITTED_BRIEF` or `PROJECT_FROZEN`
  for deletes and updates tied to a submission or frozen status.
- `project_submissions_brief_id_fkey` was `ON DELETE RESTRICT`.
- The owner delete policy from `20270116000000_project_owner_delete.sql` allows
  owners to delete projects in editable statuses, including `rejected` and
  `developer_clarification_required`. Those projects can already have a brief
  and submission. The cascade hit the immutable guards and failed.

Fix: migration `20270118000001_project_delete_cascade_fix.sql`.

- Recreates both trigger functions with one narrow exception.
- A child DELETE is allowed only when the parent project row no longer exists.
  This happens only during a cascade from a project DELETE.
- Direct child deletes and ordinary updates still hit the original guards.
- Changes `project_submissions_brief_id_fkey` to `ON DELETE CASCADE` so cascade
  order cannot hit a RESTRICT error.
- Does not disable triggers globally.
- Does not change the owner delete RLS policy. Non-service deletes still need
  owner role and an editable project status.
- `service_role` remains privileged for admin operations and cleanup.

Integration tests (`tests/integration/project-deletion.test.ts`, all pass):

| Case | Expected | Result |
| --- | --- | --- |
| Draft | Owner deletes; project gone | pass |
| Clarification required | Owner deletes; project gone | pass |
| Submitted for review | Owner delete denied by RLS; project, brief and submission remain | pass |
| Rejected with brief and submission | Owner deletes; brief and submission cascade-delete | pass |
| Developer clarification required with submission | Owner deletes; submission cascade-deleted | pass |
| Direct submission delete/update while project exists | Blocked: `SUBMISSIONS_IMMUTABLE` | pass |
| Direct brief delete/update while project exists | Blocked: `IMMUTABLE_SUBMITTED_BRIEF` / `PROJECT_FROZEN` | pass |
| Non-owner editor member tries to delete rejected project | Denied; project remains; owner can still delete | pass |
| Browser create/edit/delete flow | Playwright suite passes (9/9) | pass |

## 7. Gemini and Resend configuration

Updated `.env.example` lists the required and optional server variables.

| Variable | Required | Behavior when missing |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | App cannot reach Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | App cannot reach Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes for admin email records and server tasks | Server tasks return a clear not-configured error. Never expose it |
| `GEMINI_API_KEY` | Yes for AI analysis and brief generation | Project create skips analysis and writes `AI not configured; analysis skipped.`; analyze route returns a clear not-configured error; no Gemini request is made |
| `RESEND_API_KEY` | Yes for outbound email | Recorded as `not_configured`; no network request |
| `EMAIL_FROM` | Yes for outbound email | Recorded as `not_configured`; no network request |
| `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`, `GEMINI_RETRY_BASE_MS` | Optional | Built-in defaults |
| `EMAIL_PROVIDER`, `EMAIL_API_URL`, `EMAIL_MAX_ATTEMPTS`, `EMAIL_TIMEOUT_MS` | Optional | Built-in Resend defaults |
| `NEXT_PUBLIC_APP_URL` | Optional | Uses request origin. Set to hosted URL for redirect links |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional | Rate limit falls back when local values are invalid/unavailable; use valid values or memory fallback for the demo |

Verification:

- New unit test `reports a clear not_configured error when GEMINI_API_KEY is
  missing` passes.
- Existing unit test `records not_configured and makes no network request when
  provider credentials are missing` passes.
- Integration test `records not_configured and makes no provider request when
  provider credentials are missing` passes.
- Email integration tests use fake local values and do not contact Resend or
  send to real customers.
- A dev server started with `GEMINI_API_KEY="" RESEND_API_KEY="" EMAIL_FROM=""`
  served login and API requests normally.
- For hosted use: set the real values in Vercel for the Production environment.
  Verify the `EMAIL_FROM` sender/domain in Resend. Test email only to a
  controlled inbox.

## 8. Final validation results

Run on the final local changes:

| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `npm test` | 13 files passed, 92 tests passed |
| Integration tests | `npm run test:integration` | 4 files passed, 1 skipped; 26 passed, 1 skipped |
| Playwright tests | `npx playwright test` | 9 passed |
| TypeScript | `npx tsc --noEmit` | exit 0, no errors |
| ESLint | `npx eslint .` | exit 0, 0 errors, 1 pre-existing warning in `conversation-view.tsx` |
| Production build | `npm run build` | exit 0 |
| Local migrations | `npx supabase db reset` | 26/26 migrations applied clean |
| Production-like replica | archived baseline + 25 pending migrations | 25/25 applied in order, 0 failures; final schema matched local (0 diffs across tables, columns, functions, triggers, policies, constraints, indexes, RLS, table and function privileges) |
| `/api/projects` reproduction | before/after privilege migration | 500 before, 200 after; server log confirmed root cause |
| Admin provisioning script | synthetic accounts | all 7 checks passed; cleanup clean |
| Test data | synthetic only | users, projects, briefs, submissions and audit rows cleaned |

Notes:

- The skipped integration test is `tests/integration/gemini-real.test.ts`. It
  requires a live `GEMINI_API_KEY`. It passed in the earlier live run. It was
  skipped in this run to avoid external calls.
- New test files: `tests/integration/project-deletion.test.ts` (7 tests),
  `tests/integration/production-hardening.test.ts` (5 tests), plus 1 new unit
  test in `tests/unit/ai-client.test.ts`.
- `tests/integration/production-hardening.test.ts` covers API DML privileges
  with RLS, hackathon signup with profile fields, login and session, duplicate
  email handling, self-promotion denial, and admin RPC authorization.
- No real customer emails were sent. No secrets are stored in the repo.

## 9. Hosted deployment checklist

Each step needs explicit approval where it changes production.

### Before the window

- [ ] Get explicit approval for production SQL, auth config, deploy and admin
      promotion.
- [ ] Confirm the Supabase project `krrtxlmtxzgakmsxttii` and Vercel project
      `briefly-ai` (`prj_JwOE5ErEASHn3QlRhpktmbyH6LJl`) are the intended targets.
- [ ] Take a Supabase backup / note the PITR restore point.
- [ ] Confirm Vercel env vars exist for Production:
      `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
      `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`,
      `EMAIL_FROM`, `NEXT_PUBLIC_APP_URL=https://briefly-ai-workspace.vercel.app`.
      Keep `SUPABASE_SERVICE_ROLE_KEY` and provider keys server-only.
- [ ] Verify the Resend sender/domain for `EMAIL_FROM`.
- [ ] Prepare a test inbox and synthetic project data. Do not use customer data.

### Supabase Auth configuration

- [ ] Authentication → Sign In / Providers → Email: provider ON, Confirm email
      OFF, Save.
- [ ] Keep password policy and RLS enabled.
- [ ] Authentication → URL Configuration: Site URL and redirect URLs set to the
      hosted URL as listed in Section 4.
- [ ] Optional: configure custom SMTP for password reset only.

### Database reconciliation

- [ ] Step 1: mark `20261218091230` as applied. Do not run its SQL.
- [ ] Step 2: apply pending migrations 1–25 in the listed order with one
      transaction per file. Record each version.
- [ ] Step 3: run verification queries. Check table/column/function/trigger/
      policy/constraint counts, privileges, cascade FK and history count 28.
- [ ] Confirm `/api/projects` uses the new privilege migration before smoke
      tests.

### Deploy

- [ ] Merge/push the approved branch, or deploy the approved local build.
      Nothing is pushed or deployed yet.
- [ ] Deploy after the database migration succeeds.
- [ ] Confirm the deployed build reports no startup or env errors.
- [ ] Keep the previous deployment available for rollback.

### Admin bootstrap

- [ ] Have the approved admin sign up through the hosted app.
- [ ] Confirm the profile exists with role `client`.
- [ ] Run `provision_first_admin.sql` with the exact email in SQL Editor.
- [ ] Verify profile role `admin`, audit row, and login to `/admin`.

### Hosted smoke-test checklist

Use a real inbox and a fresh synthetic account. Record pass/fail for each item.

- [ ] **Registration**: sign up with email and password. Account is confirmed
      without email. You land signed in. Profile exists with name, phone,
      company and role `client`.
- [ ] **Session refresh**: refresh the page. You stay signed in.
- [ ] **Duplicate signup**: sign up again with the same email. You get the
      generic friendly error. No second account or profile is created.
- [ ] **Login**: sign out. Log in with the same credentials. Wrong password shows
      a safe error. Correct password logs in. Refresh keeps the session.
- [ ] **Customer dashboard**: open `/dashboard`. Projects load. Network shows
      `GET /api/projects` 200 (no 500). No console errors.
- [ ] **Project creation**: create a project with clear fields. Response is 201,
      project is in `draft`, and audit shows `project_created`.
- [ ] **AI analysis**: with `GEMINI_API_KEY` set, analysis runs and questions or
      requirements appear. No raw provider errors or secrets show. If the key is
      blank, project creation still succeeds and analysis is skipped safely.
- [ ] **Brief generation**: generate a brief after required answers. Brief renders
      and saves a new version. Submit for review works. A second submit is
      rejected safely.
- [ ] **Project deletion**: delete a draft project. It disappears and child
      rows are gone. A submitted project cannot be deleted by the owner while
      under review; rejected projects can be deleted by the owner.
- [ ] **Admin dashboard**: admin logs in and opens `/admin`. Admin can view
      projects, users and notifications. Admin can change a test user role and
      the audit row appears.
- [ ] **Admin authorization**: a normal customer gets denied on `/admin` and
      `/api/admin/*`. A customer cannot promote their own role.
- [ ] **Email delivery**: submission creates recipient notification rows.
      With Resend keys set, only the controlled test inbox receives email. With
      keys missing, status is `not_configured` and no provider request is made.
- [ ] **Cleanup**: delete synthetic test accounts/projects or note them for
      removal. Do not leave test admins.

### Rollback

- [ ] If a migration fails: stop. Do not continue. Fix forward or restore the
      backup/PITR.
- [ ] If the deployed app fails after DB migration: roll back the Vercel
      deployment first. The new schema is backward-compatible with expected
      checks; verify login and `/api/projects`.
- [ ] If data is damaged: restore the Step 0 backup/PITR and keep traffic off.

## 10. Remaining blockers

1. **Production has not been changed.** Approval is needed for the backup,
   migration history baseline, 25 pending migrations, auth config, deploy and
   admin promotion.
2. **Hosted `Confirm email` is not confirmed off.** Registration without email
   verification needs this dashboard change. Hosted auth config could not be
   read here (no Supabase access token stored).
3. **Hosted `/api/projects` is still 500.** The fix is local only. The new
   privilege migration must be applied to production and the app redeployed.
4. **No production admin exists.** A candidate email and approval are needed to
   run the bootstrap script. Do not promote a real account without approval.
5. **Hosted env values are not verified.** Confirm `GEMINI_API_KEY`,
   `RESEND_API_KEY`, `EMAIL_FROM`, `SUPABASE_SERVICE_ROLE_KEY` and
   `NEXT_PUBLIC_APP_URL` in Vercel. Without Gemini the demo cannot run AI
   analysis or brief generation. Without Resend, email delivery stays
   `not_configured`.
6. **Hosted smoke tests have not run.** They need the deployed build and the
   production changes above.
7. **Staging history is inconsistent.** Do not use staging for this cutover. It
   needs a separate reconciliation plan if staging must be used later.
8. **Live Gemini integration test was skipped in this run.** Early run passed
   with a live key. Rerun with a real key before the demo if AI output needs
   fresh confirmation.
9. **Earlier hosted signup rate limit.** `.test` addresses were rejected and
   `@example.com` hit a 429 rate limit. Use a real inbox for hosted smoke tests.
10. **Local demo rate-limit warning.** Local dev used stale Upstash credentials
    and fell back to memory. For the hosted demo, set valid Upstash values or
    keep the memory fallback; this is not a code failure.

## 11. Local changes prepared (branch only)

- `supabase/migrations/20270118000000_production_table_privileges.sql` — new
  privilege migration.
- `supabase/migrations/20270118000001_project_delete_cascade_fix.sql` — new
  cascade and guard fix.
- `src/app/api/projects/route.ts` — structured error logging on list failure.
- `src/lib/server/project-repo.ts` — labeled child query error logging.
- `.env.example` — Gemini, Resend and email variables documented.
- `supabase/provision_first_admin.sql` — clearer provisioning instructions.
- `tests/integration/project-deletion.test.ts` — 7 deletion and immutability
  tests.
- `tests/integration/production-hardening.test.ts` — 5 privilege, signup and
  admin authorization tests.
- `tests/unit/ai-client.test.ts` — missing Gemini key test.
- `docs/PRODUCTION_RECONCILIATION_PLAN.md` — this document.

No push, merge, deploy or production SQL was done.
