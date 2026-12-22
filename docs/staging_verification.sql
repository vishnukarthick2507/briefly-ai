-- Staging Verification Queries
-- Run these after each migration step to verify correctness.
-- All queries are read-only.

-- ============================================
-- PHASE 4 PRE-CHECKS
-- ============================================

-- 1. Confirm linked project is staging
-- (Run: supabase projects list)
-- Expected: yoblouhcqzhstnxqckdi is linked

-- 2. Confirm migration history before changes
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
-- Expected: 5 rows (20261218091230, 20261218091257, 20261218091337, 20261218091358, 20261218091401)

-- 3. Confirm bypass policies exist before dropping
SELECT tablename, policyname FROM pg_policies
WHERE schemaname = 'public'
  AND policyname IN ('submissions insert editor', 'submissions update developer');
-- Expected: 2 rows

-- 4. Confirm missing policies do NOT exist before creating
SELECT tablename, policyname FROM pg_policies
WHERE schemaname = 'public'
  AND policyname IN ('ai executions read admin', 'requirement revisions read', 'requirement revisions insert editor');
-- Expected: 0 rows

-- 5. Confirm missing functions do NOT exist
SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND proname IN ('apply_analysis_results', 'apply_answer_effects', 'submit_project_for_review',
    'review_project_submission', 'create_brief_version', 'request_project_clarification',
    'respond_project_clarification', 'admin_set_user_role', 'can_edit_project_content');
-- Expected: 0 rows

-- 6. Confirm email_notifications table does NOT exist
SELECT count(*) FROM information_schema.tables
WHERE table_schema = 'public' AND table_name = 'email_notifications';
-- Expected: 0

-- ============================================
-- PHASE 4 POST-CHECKS (after each step)
-- ============================================

-- After Step 1: Restore missing policies
SELECT tablename, policyname FROM pg_policies
WHERE schemaname = 'public'
  AND policyname IN ('ai executions read admin', 'requirement revisions read', 'requirement revisions insert editor');
-- Expected: 3 rows

-- After Step 2: Drop bypass policies
SELECT tablename, policyname FROM pg_policies
WHERE schemaname = 'public'
  AND policyname IN ('submissions insert editor', 'submissions update developer');
-- Expected: 0 rows

-- After Step 3: Apply corrected least-privilege
SELECT proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_can_exec,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND proname IN ('append_audit_event', 'record_ai_execution');
-- Expected: anon_can_exec = false for both

-- Verify mark_clarification_request_responded has NO authenticated execute
SELECT proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_can_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND proname = 'mark_clarification_request_responded';
-- Expected: auth_can_exec = false

-- After Step 4: Apply production_readiness
-- Verify 8 functions exist
SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND proname IN ('apply_analysis_results', 'apply_answer_effects', 'submit_project_for_review',
    'review_project_submission', 'create_brief_version', 'request_project_clarification',
    'respond_project_clarification', 'admin_set_user_role', 'can_edit_project_content');
-- Expected: 9 rows

-- Verify email_notifications table exists
SELECT count(*) FROM information_schema.tables
WHERE table_schema = 'public' AND table_name = 'email_notifications';
-- Expected: 1

-- Verify project_submissions has new columns
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'project_submissions'
  AND column_name IN ('submission_version', 'snapshot');
-- Expected: 2 rows

-- Verify triggers on briefs and project_submissions
SELECT t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN ('briefs', 'project_submissions') AND NOT t.tgisinternal;
-- Expected: 2 triggers (briefs_guard_mutation, project_submissions_immutable)

-- Verify RLS policies on email_notifications
SELECT tablename, policyname FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'email_notifications';
-- Expected: 0 rows (server-only writes through service role)