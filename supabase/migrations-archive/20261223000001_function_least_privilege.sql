-- Briefly AI — corrective migration: tighten function grants to least privilege.
-- Run after 20261223000000_submission_insert_hardening.sql.
--
-- Security finding (MEDIUM): RPC functions granted EXECUTE to anon and PUBLIC.
-- While internal auth.uid() checks prevent unauthenticated use, removing these
-- grants reduces the attack surface and follows least privilege.
--
-- Forward-only: no data changes. No existing migration is modified.

-- Revoke PUBLIC/anonymous access from all security-definer RPCs.
revoke all on function public.append_audit_event(uuid, text, text, text, jsonb) from public, anon;
revoke all on function public.record_ai_execution(uuid, text, text, text, text, integer, integer, integer, text, jsonb) from public, anon;
revoke all on function public.mark_clarification_request_responded() from public, anon;

-- Revoke anon access from core workflow RPCs (authenticated retains access).
revoke all on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) from anon;
revoke all on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) from anon;
revoke all on function public.submit_project_for_review(uuid, jsonb) from anon;
revoke all on function public.review_project_submission(uuid, text, text) from anon;
revoke all on function public.create_brief_version(uuid, jsonb, text, jsonb) from anon;
revoke all on function public.request_project_clarification(uuid, text, text) from anon;
revoke all on function public.respond_project_clarification(uuid, uuid, text) from anon;
revoke all on function public.admin_set_user_role(uuid, text) from anon;

-- Ensure authenticated retains execute (idempotent re-grants).
grant execute on function public.append_audit_event(uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.record_ai_execution(uuid, text, text, text, text, integer, integer, integer, text, jsonb) to authenticated;
grant execute on function public.mark_clarification_request_responded() to authenticated;
grant execute on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) to authenticated;
grant execute on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) to authenticated;
grant execute on function public.submit_project_for_review(uuid, jsonb) to authenticated;
grant execute on function public.review_project_submission(uuid, text, text) to authenticated;
grant execute on function public.create_brief_version(uuid, jsonb, text, jsonb) to authenticated;
grant execute on function public.request_project_clarification(uuid, text, text) to authenticated;
grant execute on function public.respond_project_clarification(uuid, uuid, text) to authenticated;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;
