# Archived migrations

These migration files are kept for history only. They are **not** in
`supabase/migrations` and are never applied by `supabase start`,
`supabase db reset` or `supabase db push`.

They were moved here because they broke local database setup and are listed as
excluded in `docs/staging_migration_plan.md`:

| File | Reason |
| --- | --- |
| `20261217000000_initial_schema.sql` | Duplicate of `20261218091230_initial_schema.sql` |
| `20261218000000_multi_user_platform.sql` | Duplicate of `20261218091257_multi_user_platform.sql` and `20261218091337_multi_user_platform_completion.sql` |
| `20261219000000_security_hardening.sql` | Duplicate of `20261218091358_security_hardening.sql`; superseded by `20261222000000_production_readiness.sql` |
| `20261219000001_security_corrections.sql` | Duplicate of `20261218091401_security_corrections.sql`; superseded by `20261222000000_production_readiness.sql` |
| `20261219000002_admin_project_visibility.sql` | Superseded by `20261222000000_production_readiness.sql` |
| `20261221172219_restore_missing_staging_policies.sql` | Empty file |
| `20261223000001_function_least_privilege.sql` | Contains a privilege-management bug; use `20261224000000_function_correct_privilege.sql` |

Staging already has the Dec 18 09:12–09:14 baseline migrations applied. The
remaining migrations in `supabase/migrations` apply cleanly on top of it.
