-- Update handle_new_user trigger to propagate phone and company from auth metadata
-- Run after 20261224000002_add_phone_and_company_to_profiles.sql

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_phone text;
  v_company text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, 'user@example.com'), '@', 1)
  );
  v_phone := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''), '');
  v_company := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'company'), ''), '');
  insert into public.profiles (id, full_name, email, phone, company, role)
  values (new.id, v_name, coalesce(new.email, ''), v_phone, v_company, 'client')
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Backfill phone and company for existing users (set to empty string since they were never collected)
update public.profiles set phone = '' where phone is null;
update public.profiles set company = '' where company is null;