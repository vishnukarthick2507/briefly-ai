-- Briefly AI — corrective migration: revoke authenticated from trigger-only function.
-- Step 7 (20261224000000) revoked public and anon but did not revoke authenticated
-- from mark_clarification_request_responded(), which is a trigger-only function
-- (RETURNS trigger) and must not have EXECUTE grants to any role.

revoke all on function public.mark_clarification_request_responded() from authenticated;
