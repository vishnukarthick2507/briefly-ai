-- Update profile RLS policies to allow phone and company updates
-- Run after 20261224000003_update_handle_new_user_trigger.sql

-- Drop the old policy and create a new one that allows updating name, phone, company
drop policy if exists "profiles update own name" on public.profiles;

create policy "profiles update own" on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- The prevent_profile_role_change trigger already prevents role changes by clients.
-- This policy allows name, phone, company updates while the trigger blocks role changes.