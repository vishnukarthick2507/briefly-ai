-- Briefly AI — corrective migration: revoke PUBLIC from core workflow RPCs.
-- Step 7 (20261224000000) only revoked anon from these 8 functions,
-- not PUBLIC. This migration completes the least-privilege intent.

-- Revoke PUBLIC EXECUTE from all 8 core workflow RPC functions.
revoke all on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) from public;
revoke all on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) from public;
revoke all on function public.submit_project_for_review(uuid, jsonb) from public;
revoke all on function public.review_project_submission(uuid, text, text) from public;
revoke all on function public.create_brief_version(uuid, jsonb, text, jsonb) from public;
revoke all on function public.request_project_clarification(uuid, text, text) from public;
revoke all on function public.respond_project_clarification(uuid, uuid, text) from public;
revoke all on function public.admin_set_user_role(uuid, text) from public;

-- Ensure anon EXECUTE is revoked (idempotent, completes Step 7 intent).
revoke all on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) from anon;
revoke all on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) from anon;
revoke all on function public.submit_project_for_review(uuid, jsonb) from anon;
revoke all on function public.review_project_submission(uuid, text, text) from anon;
revoke all on function public.create_brief_version(uuid, jsonb, text, jsonb) from anon;
revoke all on function public.request_project_clarification(uuid, text, text) from anon;
revoke all on function public.respond_project_clarification(uuid, uuid, text) from anon;
revoke all on function public.admin_set_user_role(uuid, text) from anon;

-- Re-grant authenticated EXECUTE (idempotent, ensures access after revoke).
grant execute on function public.apply_analysis_results(uuid, jsonb, jsonb, jsonb, jsonb, text) to authenticated;
grant execute on function public.apply_answer_effects(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, boolean) to authenticated;
grant execute on function public.submit_project_for_review(uuid, jsonb) to authenticated;
grant execute on function public.review_project_submission(uuid, text, text) to authenticated;
grant execute on function public.create_brief_version(uuid, jsonb, text, jsonb) to authenticated;
grant execute on function public.request_project_clarification(uuid, text, text) to authenticated;
grant execute on function public.respond_project_clarification(uuid, uuid, text) to authenticated;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;
