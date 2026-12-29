-- Briefly AI — anonymous customer access.
--
-- Public visitors now use Supabase anonymous sessions. They have no email or
-- password, get role "client" in profiles, and are still bound by every RLS
-- policy, ownership check and RPC guard that existing customers used.
--
-- Admin security is unchanged: anonymous users cannot become admins, cannot
-- read admin-only tables, and admin RPCs still require is_admin().
--
-- Apply this migration to production only after enabling anonymous sign-ins in
-- Supabase Auth settings (Authentication > Sign In / Providers > Anonymous).

-- Give guest profiles a clear display name instead of an empty string.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_name text;
  v_phone text;
  v_company text;
begin
  v_email := coalesce(new.email, '');
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    case
      when btrim(v_email) = '' then 'Guest user'
      else split_part(v_email, '@', 1)
    end
  );
  v_phone := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''), '');
  v_company := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'company'), ''), '');
  insert into public.profiles (id, full_name, email, phone, company, role)
  values (new.id, v_name, btrim(v_email), v_phone, v_company, 'client')
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Backfill any guest profile created before this migration.
update public.profiles
set full_name = 'Guest user'
where (full_name is null or btrim(full_name) = '')
  and (email is null or btrim(email) = '');
