-- Briefly AI — corrective migration: remove direct submission INSERT bypass.
-- Run after 20261222000000_production_readiness.sql.
--
-- Security finding (HIGH): the `submissions insert editor` policy on
-- public.project_submissions allowed any authenticated user who could edit the
-- project to directly INSERT submission records, bypassing the
-- submit_project_for_review() RPC and its comprehensive validation
-- (project status, open clarifications, brief existence, version computation,
-- immutable snapshot, audit event creation).
--
-- The RPC runs as SECURITY DEFINER (owner: postgres) so it bypasses RLS
-- and can still insert. Removing the policy ensures the RPC is the sole
-- path for creating submissions.
--
-- Forward-only: no data changes. No existing migration is modified.

drop policy if exists "submissions insert editor" on public.project_submissions;

-- Also remove the direct UPDATE bypass on submission decisions. The
-- project_submissions_immutable trigger still allows UPDATE of decision,
-- decision_reason, decided_by and decided_at before a decision is made, and
-- the review_project_submission RPC (SECURITY DEFINER, owner postgres) is the
-- intended path. Removing this policy prevents developers from forging a
-- decision without the RPC's status/clarification checks.
drop policy if exists "submissions update developer" on public.project_submissions;

-- Re-create a read-only SELECT policy (already exists, but make explicit).
-- No INSERT or UPDATE policy is provided for authenticated users; the only
-- mutation path is through the SECURITY DEFINER RPC functions.

comment on table public.project_submissions is
  'Submissions are created exclusively through submit_project_for_review() and '
  'decided through review_project_submission(). Direct INSERT/UPDATE by '
  'authenticated users is intentionally disallowed; RLS enforces this.';
