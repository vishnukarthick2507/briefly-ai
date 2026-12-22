-- Briefly AI — corrected least-privilege migration.
-- Run after 20261223000001_function_least_privilege.sql (or 20261223000000 if re-running).
-- Fixes: mark_clarification_request_responded is trigger-only, not an RPC.
-- Do not grant direct EXECUTE to authenticated users for trigger functions.
-- Preserve authenticated access for all security-definer RPC functions.

-- Revoke PUBLIC and anon from all functions that previously had grants,
-- then selectively re-grant only to authenticated.

-- First, revoke all PUBLIC and anon EXECUTE grants on these RPC functions.
-- These functions use security definer and handle authenticated operations only.

revoke all on function public.append_audit_event(uuid, text, text, text, jsonb) from public, anon;
revoke all on function public.record_ai_execution(uuid, text, text, text, text, integer, integer, integer, text, jsonb) from public, anon;

-- mark_clarification_request_responded is a TRIGGER function (RETURNS trigger).
-- It should NOT have EXECUTE granted to authenticated users.
-- The trigger runs automatically on table operations; no RPC execution is needed.
-- Remove any accidental EXECUTE grants.
revoke all on function public.mark_clarification_request_responded() from public, anon;

-- Core workflow RPC functions — revoke anon/PUBLIC, re-grant authenticated only.
revoke all on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) from anon;
revoke all on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) from anon;
revoke all on function public.submit_project_for_review(uuid, jsonb) from anon;
revoke all on function public.review_project_submission(uuid, text, text) from anon;
revoke all on function public.create_brief_version(uuid, jsonb, text, jsonb) from anon;
revoke all on function public.request_project_clarification(uuid, text, text) from anon;
revoke all on function public.respond_project_clarification(uuid, uuid, text) from anon;
revoke all on function public.admin_set_user_role(uuid, text) from anon;

-- Re-grant execute to authenticated users only (least privilege).
-- Authenticated users are the signed-in users who run the application,
-- not the anon/public role.
grant execute on function public.append_audit_event(uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.record_ai_execution(uuid, text, text, text, text, integer, integer, integer, text, jsonb) to authenticated;

-- Do NOT grant execute on mark_clarification_request_responded() to authenticated.
-- It is a trigger-only function; execution happens automatically via PG triggers.
-- Granting direct EXECUTE creates an unnecessary attack surface.

-- Core workflow RPC functions — authenticated retain execute.
grant execute on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) to authenticated;
grant execute on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) to authenticated;
grant execute on function public.submit_project_for_review(uuid, jsonb) to authenticated;
grant execute on function public.review_project_submission(uuid, text, text) to authenticated;
grant execute on function public.create_brief_version(uuid, jsonb, text, jsonb) to authenticated;
grant execute on function public.request_project_clarification(uuid, text, text) to authenticated;
grant execute on function public.respond_project_clarification(uuid, uuid, text) to authenticated;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;