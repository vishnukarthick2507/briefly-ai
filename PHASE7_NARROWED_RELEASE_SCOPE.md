# Briefly AI — Phase 7: Narrowed Release Scope (Auth/Admin Only)

**Scope:** Authentication, Google OAuth, admin-only notification access, notification dashboard fixes, required security utilities, required tests, and required database migrations.

**Excluded:** AI agent code, project workflow, submission flow, UI redesign, unrelated feature work.

## 1. Authentication (Required)

| File | Why required |
|---|---|
| `src/app/api/auth/google/route.ts` | Google OAuth initiation endpoint; checks provider enabled, validates `next`, returns Google authorization URL. |
| `src/app/auth/callback/route.ts` | Exchanges OAuth authorization code for a Supabase session; maps provider errors to safe login errors. |
| `src/app/auth/signout/route.ts` | Signs out and clears session cookies; redirects to `/login`. |
| `src/app/api/auth/login/route.ts` | Email/password login; validates credentials, fetches profile, returns user with role. |
| `src/app/api/auth/signup/route.ts` | Email/password registration; creates user with `full_name` metadata; returns `needsEmailConfirmation`. |
| `src/app/api/auth/session/route.ts` | Returns current session user and role from Supabase cookies. |
| `src/app/api/auth/password-reset/route.ts` | Sends password reset email with callback redirect. |
| `src/app/api/auth/resend-verification/route.ts` | Resends signup verification email. |
| `src/app/api/auth/update-password/route.ts` | Updates password for authenticated user. |
| `src/app/login/page.tsx` | Login page; reads `?next` and `?error` search params. |
| `src/app/signup/page.tsx` | Signup page; reads `?next` search param. |
| `src/lib/server/auth-helpers.ts` | `appOrigin(request)` and `safeNextPath(value)` — used by all auth routes for redirects and redirect validation. |
| `src/lib/services/auth-service.ts` | `serverAuthService` implementation — calls auth API routes, manages client-side user state. |
| `src/lib/supabase/server.ts` | `createSupabaseServerClient()` — SSR Supabase client with cookie handling. |
| `src/proxy.ts` | Next.js middleware — refreshes Supabase session cookies, protects routes, redirects unauthenticated users. |

## 2. Google OAuth (Required)

| File | Why required |
|---|---|
| `src/app/api/auth/google/route.ts` | (listed above) Google OAuth initiation. |
| `src/components/auth/auth-view.tsx` | Contains "Continue with Google" button, Google icon, friendly error messages for OAuth failures. |

## 3. Admin-Only Notification Access (Required)

| File | Why required |
|---|---|
| `src/app/admin/layout.tsx` | Admin layout guard — allows only `developer` and `admin` roles; redirects others to `/dashboard`. |
| `src/app/admin/notifications/layout.tsx` | Admin-only notification guard — requires `role === "admin"`; redirects non-admin to `/admin`, unauthenticated to `/login`. |
| `src/app/api/admin/notifications/route.ts` | Admin notifications API — `requireAdmin` enforced; returns notification records. |
| `src/app/api/admin/notifications/[id]/retry/route.ts` | Admin retry endpoint — `requireAdmin` enforced; retries failed notifications. |
| `src/app/admin/page.tsx` | Admin dashboard — review queue for submitted projects; links to users and notifications. |
| `src/app/admin/users/page.tsx` | Admin users page — lists users, allows role changes. |
| `src/app/api/admin/users/route.ts` | Admin users API — `requireAdmin` enforced; lists profiles. |
| `src/app/api/admin/users/[id]/role/route.ts` | Role change API — `requireAdmin` enforced; calls `admin_set_user_role` RPC. |
| `src/app/api/admin/projects/[id]/assignment/route.ts` | Admin assignment API — `requireAdmin` enforced. |
| `src/lib/server/api.ts` | Contains `requireUser`, `requireRole`, `requireDeveloper`, `requireAdmin` — used by all protected routes. |

## 4. Notification Dashboard Fixes (Required)

| File | Why required |
|---|---|
| `src/app/admin/notifications/page.tsx` | Notification dashboard page — responsive table, UTC timestamps, retry visibility, error wrapping. |
| `src/app/admin/notifications/layout.tsx` | (listed above) Admin-only guard. |

## 5. Required Supporting Security Utilities (Required)

| File | Why required |
|---|---|
| `src/lib/server/rate-limit.ts` | Rate limiting for auth and API routes; used by `/api/auth/google`, `/api/auth/login`, `/api/auth/signup`, and other auth endpoints. |
| `src/lib/supabase/admin.ts` | Server-only admin Supabase client; used for privileged operations (email delivery records). |
| `src/types/index.ts` | `UserRole` type (`client`, `developer`, `admin`) — used by auth and admin code. |

## 6. Required Tests (Required)

| File | Why required |
|---|---|
| `tests/unit/auth-helpers.test.ts` | Tests `appOrigin` and `safeNextPath` — redirect validation and production domain handling. |
| `tests/unit/oauth-route.test.ts` | Tests Google OAuth route — provider disabled (503), provider enabled (URL returned), error handling. |
| `tests/e2e/auth-oauth.spec.ts` | 5 tests: email/password signup/signin/logout/persistence, OAuth initiation safety, OAuth callback safety, Google-like profile creation and role preservation. |
| `tests/e2e/admin-notifications.spec.ts` | 4 tests: admin sign-in and notification dashboard, client denial, developer denial, unauthenticated denial. |
| `tests/helpers/local.ts` | Test helper — local Supabase config, synthetic user creation, cleanup. |

## 7. Required Database Migrations (Auth/Admin Subset)

These 9 migrations are required for authentication and admin authorization. The remaining 12 migrations are project-workflow related and should be in a separate release.

| # | Migration file | Why required |
|---|---|---|
| 1 | `20261217000000_initial_schema.sql` | Base tables (projects, requirements, questions, answers, briefs) with RLS. Already in production. |
| 2 | `20261218000000_multi_user_platform.sql` | Creates `profiles` table, `handle_new_user` trigger, RLS policies, helper functions (`is_admin`, `is_developer_or_admin`, `current_app_role`), role-change prevention trigger. |
| 3 | `20261218091257_multi_user_platform.sql` | Enhanced profiles table, `handle_new_user` with `on conflict (id) do nothing`, `prevent_profile_role_change` trigger. |
| 4 | `20261218091358_security_hardening.sql` | Profiles RLS hardening. |
| 5 | `20261218091401_security_corrections.sql` | Further RLS and policy corrections. |
| 6 | `20261219000000_security_hardening.sql` | Additional security hardening. |
| 7 | `20261219000001_security_corrections.sql` | Further RLS corrections. |
| 8 | `20261219000002_admin_project_visibility.sql` | Admin project visibility policies. |
| 9 | `20261222000000_production_readiness.sql` | `admin_set_user_role` function, `prevent_profile_role_change` update with admin bypass, production readiness. |

**Excluded migrations (project-workflow, not auth/admin):**
- `20261218091230_initial_schema.sql` — duplicate of initial schema (skip if already applied).
- `20261218091337_multi_user_platform_completion.sql` — workflow completion (review separately).
- `20261221000000_workflow_integrity.sql` — workflow integrity functions.
- `20261221000001_submit_resubmission_states.sql` — submission states.
- `20261221172219_restore_missing_staging_policies.sql` — empty file (no-op).
- `20261221172337_restore_missing_staging_policies.sql` — staging policy restore.
- `20261223000000_submission_insert_hardening.sql` — submission insert hardening.
- `20261223000001_function_least_privilege.sql` — function privilege hardening.
- `20261224000000_function_correct_privilege.sql` — function privilege correction.
- `20261224000001_submit_resubmission_fix.sql` — submission resubmission fix.
- `20261224000002_revoke_public_from_core_workflow_rpcs.sql` — RPC privilege revocation.
- `20261224000003_revoke_authenticated_from_trigger_function.sql` — trigger function privilege revocation.

## 8. Required Configuration Files

| File | Why required |
|---|---|
| `next.config.ts` | CSP headers, dev origins, build settings. Auth flows depend on CSP `connect-src 'self'`. |
| `src/types/index.ts` | (listed in section 5) `UserRole` type. |

## 9. Excluded Files and Reasons

| File / Pattern | Exclusion reason |
|---|---|
| `src/lib/ai/*` | AI agent code — unrelated to auth/admin. |
| `src/lib/workflow/*` | Workflow orchestration — unrelated to auth/admin. |
| `src/lib/services/project-service.ts` | Project service — unrelated to auth/admin. |
| `src/lib/services/supabase-project-service.ts` | Supabase project service — unrelated to auth/admin. |
| `src/lib/services/mock-project-service.ts` | Mock project service — unrelated to auth/admin. |
| `src/components/dashboard/*` | Dashboard view — unrelated to auth/admin. |
| `src/components/projects/*` | Project components — unrelated to auth/admin. |
| `src/components/questions/*` | Question components — unrelated to auth/admin. |
| `src/components/requirements/*` | Requirement components — unrelated to auth/admin. |
| `src/components/review/*` | Review components — unrelated to auth/admin. |
| `src/components/risks/*` | Risk components — unrelated to auth/admin. |
| `src/components/brief/*` | Brief components — unrelated to auth/admin. |
| `src/components/activity/*` | Activity components — unrelated to auth/admin. |
| `src/app/(app)/*` | App route group (dashboard, projects) — unrelated to auth/admin. |
| `src/app/api/projects/*` | Project API routes — unrelated to auth/admin. |
| `src/app/api/admin/projects/*` (except assignment) | Project admin routes — unrelated to auth/admin. |
| `docs/*` (except AUTH_AND_TEAM_SETUP.md) | Documentation — not part of code release. |
| `PHASE*.md` | Phase-internal reports — not part of code release. |
| `.next/` | Build artifacts. |
| `.env.local` | Local secrets. |
| `test-results/` | Test output. |
| `pnpm-lock.yaml`, `package-lock.json` | Lockfiles — environment-specific. |

## 10. Corrected Counts

| Item | Value |
|---|---|
| Git branch | `feature/premium-frontend` |
| HEAD commit | `b44d9f5` |
| `main` HEAD | `7059cc931af300ca1329b431a790f6150f93fc57` |
| Modified (M) | 56 |
| Deleted (D) | 2 (`src/lib/supabase/browser.ts`, `src/lib/workflow/status-machine.ts`) |
| Untracked (??) | 45 entries (some are collapsed directories) |
| Untracked (all files) | 73 (including ignored files like `.next/`) |
| Tracked changes vs `main` | 74 paths |
| Total migration files | 21 |
| Auth/admin migration files | 9 |
| Unit test files | 10 |
| Unit tests | 65 |
| E2E test files | 3 (auth-oauth, admin-notifications, workflow) |
| E2E tests (auth + admin) | 9 (5 + 4) |
| TypeScript errors | 0 |
| Production build | exit 0 |

## 11. Remaining Blockers

1. Vercel SSO protection on all deployments — blocks production access.
2. Production runs commit `7059cc9` — no auth code deployed.
3. Google OAuth not configured or tested — no Client ID/Secret, no Google Cloud settings.
4. Supabase production settings unverified — Site URL, Redirect URLs, Google provider.
5. `NEXT_PUBLIC_APP_URL` not set in Vercel production.
6. No real Google authorization/callback has succeeded.
7. Report counts corrected but release scope still needs PR review.

## 12. Final Decision

**NO-GO for production deployment.**  
**GO for code review and pull request preparation.**

The narrowed auth/admin release scope is defined above. After PR review and approval, the deployment sequence from the main report applies, with the narrowed file list replacing the broad recommendations.