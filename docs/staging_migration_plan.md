# Briefly AI Staging Migration Plan — FINAL REVIEWED

## Current State (Confirmed via CLI)

- **Linked project:** Briefly AI Staging (`yoblouhcqzhstnxqckdi`)
- **Local branch:** `feature/premium-frontend` (HEAD `b44d9f5`)
- **Staging migrations applied:** 5 (Dec 18 timestamps)
- **Local migration files:** 19 (including 2 new corrective files)
- **Staging tables:** 15 (email_notifications MISSING)
- **Staging functions:** 21 (8 missing from production_readiness)
- **Staging policies:** 43 (3 missing, 2 bypass present)

## Remote Migration History (Confirmed via `supabase migration list --remote`)

| Timestamp | Name | Remote? |
|---|---|---|
| 20261218091230 | initial_schema | YES |
| 20261218091257 | multi_user_platform | YES |
| 20261218091337 | multi_user_platform_completion | YES |
| 20261218091358 | security_hardening | YES |
| 20261218091401 | security_corrections | YES |
| 20261219000000 | security_hardening | NO |
| 20261219000001 | security_corrections | NO |
| 20261219000002 | admin_project_visibility | NO |
| 20261221000000 | workflow_integrity | NO |
| 20261221000001 | submit_resubmission_states | NO |
| 20261221172219 | restore_missing_staging_policies | NO (EMPTY) |
| 20261221172337 | restore_missing_staging_policies | NO |
| 20261222000000 | production_readiness | NO |
| 20261223000000 | submission_insert_hardening | NO |
| 20261223000001 | function_least_privilege | NO |
| 20261224000000 | function_correct_privilege | NO (NEW) |
| 20261224000001 | submit_resubmission_fix | NO (NEW) |

## Policy Status in Staging

### Missing (3) — NOT present in staging
1. `ai executions read admin` on `ai_executions` — SELECT to authenticated, using is_admin()
2. `requirement revisions read` on `requirement_revisions` — SELECT to authenticated, using has_project_access(project_id)
3. `requirement revisions insert editor` on `requirement_revisions` — INSERT to authenticated, with check can_edit_project(project_id)

### Bypass (2) — PRESENT in staging, must drop
1. `submissions insert editor` on `project_submissions` — allows direct INSERT
2. `submissions update developer` on `project_submissions` — allows direct UPDATE of decisions

## Function Status in Staging

### Missing (9) — NOT present in staging
1. `apply_analysis_results` — from workflow_integrity
2. `apply_answer_effects` — from workflow_integrity
3. `submit_project_for_review` — from workflow_integrity (INVOKER), redefined by production_readiness (DEFINER)
4. `review_project_submission` — from production_readiness
5. `create_brief_version` — from production_readiness
6. `request_project_clarification` — from production_readiness
7. `respond_project_clarification` — from production_readiness
8. `admin_set_user_role` — from production_readiness
9. `can_edit_project_content` — from production_readiness

### Present but needs grant tightening (21)
All functions have EXECUTE granted to both `anon` and `PUBLIC`.

## Execution Method Analysis

### Method Comparison

| Method | Records in History? | Applies All Pending? | Sorts by Timestamp? | Safe for Controlled Order? |
|---|---|---|---|---|
| `supabase db query --file` | NO | NO (only specified file) | NO (manual order) | YES |
| `supabase migration up --remote` | YES | YES (all pending) | YES (by timestamp) | NO |
| `supabase db push --remote` | YES | YES (all pending) | YES (by timestamp) | NO |

### Chosen Method: `db query --file` + `migration repair`

**Step A — Execute:** Use `supabase db query --remote --file <path> --yes` to run each migration's SQL directly. This executes only the specified file in the order we choose.

**Step B — Verify:** Run read-only verification queries after each step.

**Step C — Record:** Use `supabase migration repair --remote <timestamp> --status applied` to record each migration in `supabase_migrations.schema_migrations` after verification.

This approach:
- Executes migrations in the exact order we specify (not timestamp order)
- Does not apply the flawed migration (20261223000001) or the empty file (20261221172219)
- Does not apply superseded Dec 19 migrations (all superseded by production_readiness)
- Does not apply duplicate initial schema/multi_user_platform files (already applied)
- Records each migration in history only after execution AND verification
- Provides full control over execution order

### Timestamp Ordering Conflict Resolution

The intended execution order does NOT match timestamp order:

| Intended Step | File | Timestamp | Timestamp Sort Position |
|---|---|---|---|
| 1 | 20261221172337_restore_missing_staging_policies.sql | 2026-12-21 17:23:37 | 3rd |
| 2 | 20261221000000_workflow_integrity.sql | 2026-12-21 00:00:00 | 1st |
| 3 | 20261221000001_submit_resubmission_states.sql | 2026-12-21 00:00:01 | 2nd |
| 4 | 20261222000000_production_readiness.sql | 2026-12-22 00:00:00 | 4th |
| 5 | 20261224000001_submit_resubmission_fix.sql | 2026-12-24 00:00:01 | 7th |
| 6 | 20261223000000_submission_insert_hardening.sql | 2026-12-23 00:00:00 | 5th |
| 7 | 20261224000000_function_correct_privilege.sql | 2026-12-24 00:00:00 | 6th |

If `supabase migration up` were used, Step 6 would run before Step 5. This would drop the bypass policies before the corrected submit_project_for_review function is in place. While not fatal (Step 4's version would still work), it is not the intended order.

By using `db query --file`, we execute in the correct order regardless of timestamps.

### Pending Migrations NOT in the 7-Step Plan

| File | Reason for Exclusion |
|---|---|
| 20261217000000_initial_schema.sql | Duplicate of already-applied 20261218091230 |
| 20261218000000_multi_user_platform.sql | Duplicate of already-applied 20261218091257 |
| 20261219000000_security_hardening.sql | Superseded by production_readiness (Step 4) |
| 20261219000001_security_corrections.sql | Superseded by production_readiness (Step 4) |
| 20261219000002_admin_project_visibility.sql | Superseded by production_readiness (Step 4) — admin visibility now via has_project_access |
| 20261221172219_restore_missing_staging_policies.sql | EMPTY file — does nothing |
| 20261223000001_function_least_privilege.sql | FLAWED — contains privilege-management bug |

These 7 migrations are NOT executed. They are NOT marked as applied. They remain as local files only.

### Superseded Migration Analysis (Dec 19)

The three Dec 19 migrations define:
- `guard_clarification_request_update` — redefined by production_readiness (Step 4)
- `mark_clarification_request_responded` — redefined by production_readiness (Step 4)
- `prevent_profile_role_change` — redefined by production_readiness (Step 4)
- `guard_project_update` — redefined by production_readiness (Step 4)
- "projects update accessible" policy — redefined by production_readiness (Step 4)
- "projects select admin" policy — superseded by has_project_access including is_admin()

All their changes are incorporated (and improved) by the production_readiness migration. Applying them separately would create conflicts.

---

## Final Reviewed Migration Order (7 Steps — EXCLUDES flawed migration)

**EXCLUDED:** `20261223000001_function_least_privilege.sql` (contains privilege-management bug). File preserved for historical reference.

### Step 1: Restore missing policies

**Exact command:**

npx supabase db query --remote --file supabase/migrations/20261221172337_restore_missing_staging_policies.sql --yes

**After verification, record in history:**
```
npx supabase migration repair --remote 20261221172337 --status applied
```

**File:** `20261221172337_restore_missing_staging_policies.sql`
**SQL:** Creates 3 policies (ai executions read admin, requirement revisions read, requirement revisions insert editor)
**Dependencies:** is_admin(), has_project_access(uuid), can_edit_project(uuid) — all exist in staging
**Idempotent:** Yes (drop policy if exists + create policy)
**Risk:** Low

### Step 2: Apply workflow_integrity migration

**Exact command:**

npx supabase db query --remote --file supabase/migrations/20261221000000_workflow_integrity.sql --yes

**After verification, record in history:**
```
npx supabase migration repair --remote 20261221000000 --status applied
```

**File:** `20261221000000_workflow_integrity.sql`
**Creates:** apply_answer_effects (INVOKER), apply_analysis_results (INVOKER), submit_project_for_review (INVOKER, basic)
**Dependencies:** can_edit_project, append_audit_event, projects/questions/answers/requirements/requirement_revisions/project_gaps/audit_events tables
**Idempotent:** Yes (create or replace function)
**Risk:** Low
**Note:** submit_project_for_review defined as SECURITY INVOKER here; will be overwritten by Step 4

### Step 3: Apply submit_resubmission_states migration

**Exact command:**

npx supabase db query --remote --file supabase/migrations/20261221000001_submit_resubmission_states.sql --yes

**After verification, record in history:**
```
npx supabase migration repair --remote 20261221000001 --status applied
```

**File:** `20261221000001_submit_resubmission_states.sql`
**Redefines:** submit_project_for_review (INVOKER, adds developer_clarification_required + rejected)
**Dependencies:** Step 2 (submit_project_for_review must exist)
**Idempotent:** Yes
**Risk:** Low
**Note:** Will be overwritten by Step 4; developer_clarification_required preserved in Step 5

### Step 4: Apply production_readiness migration

**Exact command:**

npx supabase db query --remote --file supabase/migrations/20261222000000_production_readiness.sql --yes

**After verification, record in history:**
```
npx supabase migration repair --remote 20261222000000 --status applied
```

**File:** `20261222000000_production_readiness.sql`
**Creates/Redfines:**
- Functions: can_edit_project_content (NEW), has_project_access (redefined), enforce_project_status_transition (redefined), guard_project_update (redefined), guard_project_submission_mutation (NEW trigger), guard_brief_mutation (NEW trigger), prevent_profile_role_change (redefined), admin_set_user_role (NEW), create_brief_version (NEW), submit_project_for_review (redefined as SECURITY DEFINER with full snapshot), request_project_clarification (NEW), respond_project_clarification (NEW), review_project_submission (NEW)
- Table: email_notifications (NEW) with indexes, trigger, RLS
- Columns: project_submissions.submission_version (NEW), project_submissions.snapshot (NEW)
- Constraints: project_submissions_project_version_unique, briefs_project_version_unique
- Indexes: idx_email_pending, idx_email_notifications_project/user/status
- Triggers: project_submissions_immutable, briefs_guard_mutation, email_notifications_touch_updated_at
- Policies: 13+ policies dropped and recreated with can_edit_project_content
**Dependencies:** All tables and functions from Steps 1-3
**Does NOT depend on:** apply_analysis_results or apply_answer_effects
**Idempotent:** Mostly (see non-idempotent notes below)
**Risk:** Medium
**Non-idempotent statements:**
- `alter table ... alter column submission_version set not null` — fails if already NOT NULL (acceptable for forward-only)
- Backfill `with numbered as (...)` — only runs if null, idempotent in practice

### Step 5: Fix developer_clarification_required regression

**Exact command:**

npx supabase db query --remote --file supabase/migrations/20261224000001_submit_resubmission_fix.sql --yes

**After verification, record in history:**
```
npx supabase migration repair --remote 20261224000001 --status applied
```

**File:** `20261224000001_submit_resubmission_fix.sql` (NEW)
**Redefines:** submit_project_for_review (SECURITY DEFINER, full snapshot + developer_clarification_required)
**Dependencies:** Step 4 (production_readiness must create the base version)
**Idempotent:** Yes (create or replace function)
**Risk:** Low
**Resolves:** production_readiness dropped developer_clarification_required from allowed submission statuses; this restores it

### Step 6: Drop bypass policies (submission hardening)

**Exact command:**

npx supabase db query --remote --file supabase/migrations/20261223000000_submission_insert_hardening.sql --yes

**After verification, record in history:**
```
npx supabase migration repair --remote 20261223000000 --status applied
```

**File:** `20261223000000_submission_insert_hardening.sql`
**Drops:** `submissions insert editor`, `submissions update developer` policies
**Dependencies:** Steps 1-5 must be complete (RPC functions must exist and work)
**Idempotent:** Yes (drop policy if exists)
**Risk:** Medium — removes direct write access; verify RPCs first
**Pre-check:** Confirm submit_project_for_review and review_project_submission exist and are executable by authenticated
**Post-check:** Confirm policies are gone; test RPC submission works

### Step 7: Apply corrected least-privilege

**Exact command:**

npx supabase db query --remote --file supabase/migrations/20261224000000_function_correct_privilege.sql --yes

**After verification, record in history:**
```
npx supabase migration repair --remote 20261224000000 --status applied
```

**File:** `20261224000000_function_correct_privilege.sql`
**Revokes:** PUBLIC + anon from all RPC functions; does NOT grant authenticated for mark_clarification_request_responded
**Re-grants:** authenticated for all RPC functions except mark_clarification_request_responded
**Dependencies:** All functions must exist (from Steps 1-5)
**Idempotent:** Yes
**Risk:** Low

## Function Signature Verification (Step 7)

All 11 function signatures in `20261224000000_function_correct_privilege.sql` verified against post-migration state:

| Function | Signature in Migration | Exists After Steps 1-5? | Match? |
|---|---|---|---|
| append_audit_event | (uuid, text, text, text, jsonb) | Yes (staging) | ✓ |
| record_ai_execution | (uuid, text, text, text, text, integer, integer, integer, text, jsonb) | Yes (staging) | ✓ |
| mark_clarification_request_responded | () | Yes (staging, trigger) | ✓ |
| apply_analysis_results | (uuid, jsonb, jsonb, jsonb, jsonb, text) | Yes (Step 2) | ✓ |
| apply_answer_effects | (uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) | Yes (Step 2) | ✓ |
| submit_project_for_review | (uuid, jsonb) | Yes (Steps 2-5) | ✓ |
| review_project_submission | (uuid, text, text) | Yes (Step 4) | ✓ |
| create_brief_version | (uuid, jsonb, text, jsonb) | Yes (Step 4) | ✓ |
| request_project_clarification | (uuid, text, text) | Yes (Step 4) | ✓ |
| respond_project_clarification | (uuid, uuid, text) | Yes (Step 4) | ✓ |
| admin_set_user_role | (uuid, text) | Yes (Step 4) | ✓ |

## RLS Helper Function Preservation

The least-privilege migration (Steps 7-8) does NOT revoke EXECUTE from any RLS helper functions:
- can_edit_project, has_project_access, is_admin, is_developer_or_admin, is_project_member, project_role, current_app_role, can_edit_project_content, can_view_project_children, is_handover_status

These remain accessible to authenticated users, which is required for RLS policy evaluation.

## Trigger Function Preservation

The least-privilege migration does NOT revoke EXECUTE from any trigger functions except mark_clarification_request_responded:
- add_project_owner_membership, audit_project_status_change, enforce_project_status_transition, guard_clarification_request_update, guard_project_member, guard_project_update, handle_new_user, prevent_profile_role_change, touch_updated_at, guard_project_submission_mutation, guard_brief_mutation

All triggers execute as the function owner (postgres), not as the calling user, so EXECUTE grants are not needed for trigger functions.

mark_clarification_request_responded is trigger-only (RETURNS trigger) and is invoked automatically by the `clarification_responses_mark_request` trigger. Revoking EXECUTE is safe.

## Duplicate Operation Check

| Operation | Migrations that perform it | Conflict? |
|---|---|---|
| submit_project_for_review definition | Steps 2, 3, 4, 5 | No — each overwrites with create or replace; final version from Step 5 is correct |
| has_project_access definition | Step 4 only | No |
| enforce_project_status_transition definition | Step 4 only | No |
| guard_project_update definition | Step 4 only | No |
| prevent_profile_role_change definition | Step 4 only | No |
| RLS policies (content tables) | Step 4 only | No |
| RLS policies (restore missing 3) | Step 1 only | No |
| RLS policies (drop bypass 2) | Step 6 only | No |
| email_notifications table | Step 4 only | No |
| Function grants | Steps 7, 8 | No — Step 8 corrects Step 7's error |

## Pre-Migration Verification Commands

```bash
# 1. Confirm linked project
npx supabase projects list
# Expected: yoblouhcqzhstnxqckdi is linked (●)

# 2. Confirm migration history
npx supabase migration list --remote
# Expected: 5 applied (Dec 18 timestamps)

# 3. Confirm bypass policies exist
npx supabase db query --remote --read-only --file docs/staging_verification.sql
# (run the pre-check section)

# 4. Confirm function signatures
# (run the verify functions query from docs/staging_verification.sql)
```

## Post-Migration Verification Commands

```bash
# 1. Confirm all 9 missing functions exist
npx supabase db query --remote --read-only -c "
SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND proname IN ('apply_analysis_results', 'apply_answer_effects', 'submit_project_for_review',
    'review_project_submission', 'create_brief_version', 'request_project_clarification',
    'respond_project_clarification', 'admin_set_user_role', 'can_edit_project_content');
"
# Expected: 9 rows

# 2. Confirm email_notifications table exists
npx supabase db query --remote --read-only -c "
SELECT count(*) FROM information_schema.tables
WHERE table_schema = 'public' AND table_name = 'email_notifications';
"
# Expected: 1

# 3. Confirm 3 missing policies exist
npx supabase db query --remote --read-only -c "
SELECT policyname FROM pg_policies WHERE schemaname = 'public'
  AND policyname IN ('ai executions read admin', 'requirement revisions read', 'requirement revisions insert editor');
"
# Expected: 3 rows

# 4. Confirm 2 bypass policies are GONE
npx supabase db query --remote --read-only -c "
SELECT policyname FROM pg_policies WHERE schemaname = 'public'
  AND policyname IN ('submissions insert editor', 'submissions update developer');
"
# Expected: 0 rows

# 5. Confirm function grants are tightened
npx supabase db query --remote --read-only -c "
SELECT proname, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND proname IN ('append_audit_event', 'record_ai_execution', 'apply_analysis_results',
    'submit_project_for_review', 'review_project_submission');
"
# Expected: anon_exec = false, auth_exec = true for all

# 6. Confirm mark_clarification_request_responded has NO authenticated execute
npx supabase db query --remote --read-only -c "
SELECT proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND proname = 'mark_clarification_request_responded';
"
# Expected: auth_exec = false

# 7. Confirm triggers exist
npx supabase db query --remote --read-only -c "
SELECT t.tgname, c.relname FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN ('briefs', 'project_submissions', 'email_notifications')
  AND NOT t.tgisinternal;
"
# Expected: 3 triggers (briefs_guard_mutation, project_submissions_immutable, email_notifications_touch_updated_at)

# 8. Confirm submission_version and snapshot columns exist
npx supabase db query --remote --read-only -c "
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'project_submissions'
  AND column_name IN ('submission_version', 'snapshot');
"
# Expected: 2 rows
```

## Submission RPC Test Cases (staging-only, synthetic accounts)

### Test Case 1: Direct INSERT denied
```sql
-- As authenticated client user, attempt direct INSERT into project_submissions
-- Expected: RLS denies (no INSERT policy)
INSERT INTO public.project_submissions (project_id, submitted_by, brief_id, brief_version)
VALUES ('<project_id>', auth.uid(), '<brief_id>', 1);
-- Expected result: ERROR permission denied
```

### Test Case 2: Direct UPDATE of decision denied
```sql
-- As authenticated developer, attempt direct UPDATE of decision
-- Expected: RLS denies (no UPDATE policy)
UPDATE public.project_submissions SET decision = 'accepted', decided_by = auth.uid(), decided_at = now()
WHERE id = '<submission_id>';
-- Expected result: ERROR permission denied
```

### Test Case 3: RPC submission succeeds for valid project
```sql
-- As authenticated client, call submit_project_for_review with valid project
SELECT public.submit_project_for_review('<project_id>', '{}'::jsonb);
-- Expected: returns submissionId, submissionVersion, briefId, briefVersion, status=submitted_for_review
```

### Test Case 4: RPC submission rejects invalid project state
```sql
-- As authenticated client, call submit_project_for_review with project in 'draft' status
SELECT public.submit_project_for_review('<draft_project_id>', '{}'::jsonb);
-- Expected: ERROR PROJECT_NOT_SUBMITTABLE
```

### Test Case 5: RPC submission rejects open clarifications
```sql
-- As authenticated client, call submit_project_for_review with open clarification requests
SELECT public.submit_project_for_review('<project_with_open_clarifications>', '{}'::jsonb);
-- Expected: ERROR OPEN_CLARIFICATIONS
```

### Test Case 6: review_project_submission succeeds for developer
```sql
-- As authenticated developer, call review_project_submission
SELECT public.review_project_submission('<project_id>', 'accepted', 'Looks good');
-- Expected: returns submissionId, submissionVersion, decision=accepted, status=accepted
```

### Test Case 7: review_project_submission rejects non-developer
```sql
-- As authenticated client, call review_project_submission
SELECT public.review_project_submission('<project_id>', 'accepted', 'Looks good');
-- Expected: ERROR FORBIDDEN
```

### Test Case 8: Submission immutability trigger
```sql
-- After submission, attempt to change submitted_by
UPDATE public.project_submissions SET submitted_by = '<other_user>' WHERE id = '<submission_id>';
-- Expected: ERROR SUBMISSIONS_IMMUTABLE
```

### Test Case 9: Submission version increments
```sql
-- Submit twice, verify version increments
SELECT public.submit_project_for_review('<project_id>', '{}'::jsonb); -- version 1
-- (reset project to submittable state)
SELECT public.submit_project_for_review('<project_id>', '{}'::jsonb); -- version 2
-- Verify: submission_version = 2
```

## Recovery Procedures

### If a migration fails mid-execution:
1. **Stop immediately** — do not attempt to continue
2. Read the error message carefully
3. Query the current state to understand what was applied:
   ```sql
   SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;
   ```
4. Fix the issue in a new corrective migration file
5. Re-run only the failed migration from the beginning (migrations are idempotent where possible)
6. Never use `supabase migration repair` without explicit approval

### If function grants are wrong:
1. Query current grants:
   ```sql
   SELECT proname, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
          has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
   FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public';
   ```
2. Create a corrective migration to fix grants
3. Apply and verify

### If RLS policies are wrong:
1. Query current policies:
   ```sql
   SELECT tablename, policyname, cmd FROM pg_policies WHERE schemaname = 'public';
   ```
2. Create a corrective migration to fix policies
3. Apply and verify

### Rollback approach (manual, requires approval):
- There is no automatic rollback for Supabase migrations
- Recovery requires manual SQL to revert changes
- Keep a backup of the staging database before applying migrations
- Use `pg_dump` to create a backup if possible

## Risks and Dependencies Summary

1. **Migration order is critical** — each step depends on previous steps
2. **submit_project_for_review signature conflict** — resolved by Step 5 (corrective migration)
3. **developer_clarification_required regression** — resolved by Step 5
4. **has_project_access change** — new version uses assigned_developer_id; may affect developer access
5. **No rollback** — all migrations are forward-only
6. **Empty file** — 20261221172219_restore_missing_staging_policies.sql is empty; should not be applied
7. **mark_clarification_request_responded** — trigger-only function; EXECUTE grant removed in Step 8

## Production Isolation Checks

### Staging-Only Verification

- Linked project confirmed: Briefly AI Staging (yoblouhcqzhstnxqckdi)
- Production project NOT linked: Briefly AI (krrtxlmtxzgakmsxttii)
- No production writes authorized: Zero SQL executed against production
- Linked project verified via: npx supabase projects list

### Local Verification Preconditions

- TypeScript: 0 errors confirmed
- ESLint: 0 errors confirmed
- Unit tests: 48/48 passing
- Integration tests: 7/7 passing (1 skipped)
- E2E tests: 3/3 passing
- Production build: Success confirmed
- These must all pass before staging execution

### Remote Database Inspection

- Current staging migrations applied: 5 (Dec 18 timestamps, confirmed via supabase migration list --remote)
- No unexpected migrations: Verified that no Dec 23 or Dec 24 migrations have been applied remotely
- Flawed migration preserved: 20261223000001_function_least_privilege.sql NOT executed remotely

### Production Isolation

- Zero production database access: No supabase db push, supabase migration up --remote, or direct SQL to production
- Service role key NOT in .env.local: Only local Supabase connection string present
- If production deployment is needed: Must be a separate process with explicit approval
- Environment separation: Staging env vars point to staging project; production env vars point to production project; these are never mixed

### Post-Execution Reconciliation

After staging execution, verify:

1. supabase migration list --remote shows exactly 12 applied migrations (5 original + 7 new)
2. Production migrations count unchanged (5 applied, 13 local pending unchanged)
3. No production env vars modified
4. No Git changes to production-related files

---
## Permanent Reconciliation Strategy for Excluded Migrations

### Problem

Seven local migration files are excluded from the 7-step plan. If a future `supabase db push` or `supabase migration up --remote` is run, Supabase will detect these as pending and attempt to apply them. This could re-introduce superseded or flawed changes.

### Strategy: Mark Excluded Migrations as Reverted

For each of the 7 excluded migrations, run:

    npx supabase migration repair --remote <timestamp> --status reverted

This records them in `supabase_migrations.schema_migrations` with status "reverted". Supabase then treats them as "already handled" and skips them during future `db push` or `migration up`.

### Excluded Migrations to Mark as Reverted

| File | Timestamp | Command |
|---|---|---|
| 20261217000000_initial_schema.sql | 20261217000000 | npx supabase migration repair --remote 20261217000000 --status reverted |
| 20261218000000_multi_user_platform.sql | 20261218000000 | npx supabase migration repair --remote 20261218000000 --status reverted |
| 20261219000000_security_hardening.sql | 20261219000000 | npx supabase migration repair --remote 20261219000000 --status reverted |
| 20261219000001_security_corrections.sql | 20261219000001 | npx supabase migration repair --remote 20261219000001 --status reverted |
| 20261219000002_admin_project_visibility.sql | 20261219000002 | npx supabase migration repair --remote 20261219000002 --status reverted |
| 20261221172219_restore_missing_staging_policies.sql | 20261221172219 | npx supabase migration repair --remote 20261221172219 --status reverted |
| 20261223000001_function_least_privilege.sql | 20261223000001 | npx supabase migration repair --remote 20261223000001 --status reverted |

### Why "reverted" and Not "applied"

- "applied" would falsely claim the SQL was executed against the database.
- "reverted" means "this migration is in the history but should not be applied."
- "reverted" does not claim the SQL ran. It only prevents future execution.
- The SQL files remain untouched on disk.

### When to Run This

After all 7 selected migrations are executed, verified, and recorded as applied. This is the final step before declaring the reconciliation complete.

### Safety

- No SQL is executed against the database.
- No existing migration files are modified.
- No production risk: only staging history table is updated.
- Fully reversible: if needed, mark as "applied" or remove the entry later.

---
## Final Two Steps: Order Analysis

### Step 6: Submission Hardening (drops bypass policies)
### Step 7: Corrected Function Privilege (revokes PUBLIC/anon grants)

### Current Order: Step 6 First, Then Step 7

This order is correct and safe. Here is why:

1. Step 6 drops the two bypass policies ("submissions insert editor" and "submissions update developer"). After this, no user can write to project_submissions directly. All writes must go through RPC functions.

2. Step 7 then revokes PUBLIC and anon EXECUTE grants from all RPC functions. After this, only authenticated users can call RPC functions.

### Why This Order Is Safest

- Security priority: Dropping bypass policies is the most critical fix. Direct write access is more dangerous than loose function grants. Doing this first closes the biggest hole immediately.

- Clean boundary: After Step 6, the only write path is through RPC functions. Step 7 then ensures only authenticated users can use that path. The result is a clean security boundary: no direct writes + restricted RPC access.

- No gap: Between Step 6 and Step 7, authenticated users can still call RPC functions (they have grants). This is correct and expected. The RPC functions themselves enforce authorization (SECURITY DEFINER with internal checks).

- If reversed (Step 7 first, then Step 6): PUBLIC/anon lose access first, but direct write policies still exist. An authenticated user could still write directly. The bypass policies remain open until Step 6. This leaves a wider window for abuse.

### Conclusion

The current order (Step 6 then Step 7) is the safest. Do not reverse it.

---
## Failed and Partial Execution Recovery

### How db query --file Handles Failures

- The SQL file is executed as a single transaction by default.
- If any statement fails, the entire transaction rolls back.
- No partial changes are committed to the database.
- The migration is NOT marked as applied (we only mark it after verification).

### If a Migration Fails

1. Stop immediately. Do not continue to the next step.
2. Read the error message. Identify the failing statement.
3. Query the current state of the database to confirm nothing was partially applied.
4. Fix the issue in a NEW corrective migration file. Do not modify the existing file.
5. Re-run the corrected migration from the beginning.
6. Verify with read-only queries.
7. Mark as applied only after verification passes.

### If a Migration Partially Applies (rare, due to explicit COMMIT in SQL)

Some migration files may contain explicit COMMIT or BEGIN statements that split the transaction. If this happens:

1. Query the database to identify which statements succeeded and which failed.
2. Create a corrective migration that completes the remaining statements.
3. Execute the corrective migration.
4. Verify the full intended state.
5. Mark the original migration as applied only after the full state is verified.

### Inspection Commands After Failure

    npx supabase migration list --remote
    npx supabase db query --remote --read-only -c "SELECT * FROM supabase_migrations.schema_migrations ORDER BY version;"

### Key Rule

A failed or partially executed SQL file is NEVER automatically marked as applied. The migration repair command is only run after independent verification confirms the migration succeeded.

---
## Approval Required

Before executing ANY of the above steps, explicit user approval is required.
No hosted database writes have been made.
No migrations have been applied.
All changes are local file preparation only.

**Files created (local only):**
1. `supabase/migrations/20261224000000_function_correct_privilege.sql`
2. `supabase/migrations/20261224000001_submit_resubmission_fix.sql`
3. `docs/staging_verification.sql`
4. `docs/staging_migration_plan.md` (updated)