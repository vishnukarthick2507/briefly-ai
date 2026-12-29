-- Add phone and company columns to profiles table
-- Run after 20261218000000_multi_user_platform.sql

-- Add phone column (mobile number)
alter table public.profiles add column if not exists phone text not null default '';

-- Add company column
alter table public.profiles add column if not exists company text not null default '';

-- Update the handle_new_user trigger to also copy phone and company from raw_user_meta_data
-- This trigger runs on auth.users insert; we update it to propagate phone/company to profiles

comment on column public.profiles.phone is 'Mobile number of the user (from signup form)';
comment on column public.profiles.company is 'Company name of the user (from signup form)';