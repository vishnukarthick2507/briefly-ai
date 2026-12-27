
-- ============================================================================
-- Briefly AI — First Admin Provisioning Script
-- ============================================================================
-- PURPOSE: Create the first admin account when no admin exists yet.
--          The admin_set_user_role() RPC requires an existing admin, so this
--          script bypasses the RPC for the initial bootstrap only.
--
-- HOW TO USE:
-- 1. Have the target user sign up via the app (client signup flow).
--    This creates an auth user and a profile with role='client'.
--    Hackathon note: with email confirmations disabled, signup confirms the
--    user immediately. If confirmations are enabled, confirm the email first.
-- 2. Open Supabase Dashboard -> SQL Editor.
-- 3. Replace '<target_user_email>' below with the user's exact email address.
-- 4. Run this script. It will only succeed if NO admin exists yet.
-- 5. After running, verify with: SELECT id, email, role FROM profiles WHERE role = 'admin';
--
-- SAFETY:
-- - This script checks that no admin exists before making changes.
-- - If an admin already exists, the script does nothing.
-- - The user must be verified (email confirmed) before running.
-- - Do NOT run this script if you already have an admin.
-- ============================================================================


-- Step 1: Verify no admin exists yet (safety guard)
do $$
begin
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'ADMIN_ALREADY_EXISTS: Cannot bootstrap admin when an admin already exists. Use admin_set_user_role() instead.';
  end if;
end $$;


-- Step 2: Find the target user's profile by email
do $$
declare
  v_user_id uuid;
  v_email text := '<target_user_email>';  -- REPLACE THIS
begin
  select id into v_user_id
  from public.profiles
  where email = v_email;

  if v_user_id is null then
    raise exception 'USER_NOT_FOUND: No profile found for email %. The user must sign up first.', v_email;
  end if;


  -- Verify the user is verified (email confirmed)
  if not exists (
    select 1
    from auth.users
    where id = v_user_id
      and email_confirmed_at is not null
  ) then
    raise exception 'USER_NOT_VERIFIED: Email is not confirmed for %. Ask the user to verify their email first.', v_email;
  end if;


  -- Update the profile role to admin
  update public.profiles
  set role = 'admin'
  where id = v_user_id;


  -- Log the action (audit event)
  insert into public.audit_events (
    project_id,
    actor_id,
    actor_role,
    event_type,
    title,
    detail,
    metadata
  )
  values (
    null,
    v_user_id,
    'admin',
    'admin_bootstrap',
    'First admin provisioned',
    'Bootstrapped admin role for ' || v_email,
    jsonb_build_object('email', v_email, 'method', 'sql_bootstrap')
  );


  raise notice 'SUCCESS: User % has been promoted to admin.', v_email;
end $$;


-- Step 3: Verify the result
select id, email, full_name, role, created_at
from public.profiles
where role = 'admin';
