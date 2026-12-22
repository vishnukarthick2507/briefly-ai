# Briefly AI — Phase 7: Safe Production Release Preparation

**Objective:** Prepare a reviewed release candidate. Do not deploy yet.

## 1. Git and Change Inventory

| Item | Value |
|---|---|
| Current branch | `feature/premium-frontend` |
| HEAD commit | `b44d9f5` (local, ahead of main `7059cc9`) |
| `main` HEAD | `7059cc931af300ca1329b431a790f6150f93fc57` |
| Working tree status | 56 modified (M), 2 deleted (D), 45 untracked (??) per `git status --short` |
| Files changed vs `7059cc9` (tracked) | 74 paths per `git diff --name-only 7059cc9` |
| Untracked files (all, including ignored) | 73 per `git ls-files --others` |
| Untracked files (not ignored) | 45 per `git status --short` (?? entries) |

**Counting method:** `git status --short` collapses untracked directories into one `??` entry per directory, so 45 `??` entries does not equal 45 files. `git ls-files --others` lists every individual untracked file recursively (73 total), including files inside ignored directories like `.next/`. `git ls-files --others --exclude-standard` would exclude ignored files. The 74 tracked changes vs `7059cc9` counts only tracked files (modified or deleted), not untracked files.

### Modified file groups

| Group | Count | Description |
|---|---|---|
| `src/app/` | 45 | Auth, admin, dashboard, callbacks, OAuth, middleware, login/signup pages, layouts, routes |
| `src/lib/` | 31 | Auth helpers, API utilities, rate limits, Supabase client, AI agents, schemas, config, storage |
| `supabase/migrations/` | 20 | 21 migration files (verified by `ls supabase/migrations/*.sql`) |
| `src/components/` | 12 | UI components, auth view, dashboard, layouts, projects, risks |
| `tests/` | 17 | 10 unit test files, 3 integration, 3 e2e (auth + admin notifications) |
| `docs/` | 7 | Setup guide, migration plan, audit reports |
| `src/types/` | 1 | Generated/updated TypeScript types |
| `src/proxy.ts` | 1 | Middleware proxy for Supabase session refresh |
| Config / lock files | 7 | package.json, pnpm-lock.yaml, next.config.ts, vitest configs, env files |

### New/deleted files summary

- 2 tracked files deleted: `src/lib/supabase/browser.ts` and `src/lib/workflow/status-machine.ts` (per `git status --short` D entries). Temporary directories (`.phase4-run`, `.phase5-run`) were already removed and are not tracked.
- New migrations: `20261222000000_production_readiness.sql` through `20261224000003_revoke_authenticated_from_trigger_function.sql`.
- New code: all `src/app/api/auth/*` routes, admin layouts, OAuth callback/signout, Google provider checks, session management, role enforcement.
- New tests: e2e auth and admin, unit auth-helpers, oauth-route.
- Unrelated changes: AI agent code, project features, UI enhancements.

## 2. Release Safety

### Migration ordering and compatibility

- Migration files use a mix of operations: `CREATE TABLE`, `CREATE POLICY`, `CREATE OR REPLACE FUNCTION`, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, `DROP POLICY IF EXISTS`, `DROP TRIGGER IF EXISTS`, `DROP CONSTRAINT IF EXISTS`, and `REVOKE ... FROM public/authenticated`. No `DROP TABLE`, `TRUNCATE`, or `DISABLE ROW LEVEL SECURITY` statements were found.
- Migration execution order follows filename sort (`20261217000000_` → `20261224000003_`).
- `handle_new_user` trigger creates a `client`-role profile for every new auth user; `prevent_profile_role_change` blocks authenticated users from changing their own role.
- `admin_set_user_role` function allows only authenticated admins to change another user's role, with last-admin protection.
- Role-change config `briefly.admin_role_change` is session-only and auto-cleared after update.
- No migrations delete data. Some migrations intentionally revoke function execute permissions from `public` and `authenticated` roles as security hardening (e.g., `20261224000002_revoke_public_from_core_workflow_rpcs.sql`, `20261224000003_revoke_authenticated_from_trigger_function.sql`). These are privilege reductions, not data loss.

### API authorization and session security

- Verified protected API routes (code inspection): `/api/admin/notifications` (requireAdmin), `/api/admin/users` (requireAdmin), `/api/admin/users/[id]/role` (requireAdmin), `/api/admin/projects/[id]/assignment` (requireAdmin), `/api/admin/projects` (requireAdmin), `/api/projects/[id]/brief/pdf` (requireAdmin). Other project routes use `requireUser` and `requireRole` in `src/lib/server/api.ts`. A full enumeration of every protected route was not performed; treat as sampled evidence.
- Session cookies set `httpOnly: true`, `secure: production`, `sameSite: "lax"`, `path: "/"`.
- `safeNextPath` blocks external, protocol-relative, and backslash-containing redirect targets.
- OAuth callback maps provider errors/cancel to safe login errors; validates `next` via `safeNextPath`.

### Google OAuth production domain

- Code uses `appOrigin(request)` which resolves to the incoming request host.
- In Vercel production, the host is `briefly-ai-workspace.vercel.app`.
- `safeNextPath` ensures `next` query parameter starts with `/` and is not external.
- `/api/auth/google` sets `redirectTo` to `appOrigin(request)/auth/callback?next=...`.
- `/auth/callback` redirects to `next` after session exchange.
- The docs placeholder `https://YOUR-DOMAIN/auth/callback` in `docs/AUTH_AND_TEAM_SETUP.md` should be replaced with `https://briefly-ai-workspace.vercel.app/auth/callback` as a documentation-only correction. This is not a dashboard setting.

### Localhost support

- `supabase/config.toml` has `site_url = "http://localhost:3000"` and `additional_redirect_urls = ["http://localhost:3000/auth/callback"]`.
- `next.config.ts` allows dev origins `127.0.0.1`, `localhost`.
- `NEXT_PUBLIC_APP_URL` falls back to request host; if unset, `localhost:3000` is used when accessed locally.
- No source file hardcodes an incorrect production URL. All production references are through env vars or Vercel host.

### Required manual configuration (not code changes)

| Service | Setting | Value |
|---|---|---|
| Vercel production | `NEXT_PUBLIC_APP_URL` | `https://briefly-ai-workspace.vercel.app` (optional; if omitted, appOrigin uses request host) |
| Supabase production project `krrtxlmtxzgakmsxttii` | Site URL | `https://briefly-ai-workspace.vercel.app` |
| Supabase production project | Allowed redirect URLs | `https://briefly-ai-workspace.vercel.app/auth/callback` and `http://localhost:3000/auth/callback` |
| Supabase production | Google provider | Enabled; Client ID and Client Secret from Google Cloud |
| Google Cloud Console | Authorized JavaScript origins | `https://briefly-ai-workspace.vercel.app` |
| Google Cloud Console | Authorized redirect URIs | `https://krrtxlmtxzgakmsxttii.supabase.co/auth/v1/callback` |
| Google Cloud Console | OAuth scopes | `openid`, `email`, `profile` |
| Google Cloud Console | Consent screen | Audience and publishing status appropriate for intended users |

## 3. Test Results

### Unit tests

```
pnpm test: 10 files, 65 tests passed (65/65)
pnpm exec tsc --noEmit: exit 0
```

### Local e2e tests (isolated server `127.0.0.1:3100`, synthetic accounts)

- `auth-oauth.spec.ts`: 5 tests pass — email/password signup/signin/logout/persistence, OAuth initiation reports missing config safely, OAuth callback handles missing/cancel/failed/invalid codes safely, Google-like synthetic user creates one profile with client role and preserves existing role.
- `admin-notifications.spec.ts`: 4 tests pass — admin sign-in, loading state, empty state, list with responsive table, timestamps, error/attempts visibility, client/developer/unauth authorization, mobile overflow at 375/768/1024/1440, API returns correct statuses.
- Combined e2e: 9 tests (5 + 4).

### Production build

```
pnpm build: exit 0
```
Output: all routes present including `/api/auth/google`, `/api/auth/callback`, `/auth/signout`, `/admin/notifications`, `/admin/users`, `/admin/projects`, review queue APIs.

### Not run (blocked)

- Production Playwright against Vercel SSO-protected domain.
- Real Google OAuth authorization and callback (no Google Client ID/Secret configured in this environment).
- Destructive database writes or real account creation.

### Development warnings (non-blocking)

- React CSP `eval()` warning in development (known, CSP unchanged).
- Next.js `Date.now()` prerender warning during build (known, non-blocking).

## 4. Release Candidate Summary

### Recommended files for release

| Category | Files |
|---|---|
| Authentication | `src/app/api/auth/google/route.ts`, `src/app/auth/callback/route.ts`, `src/app/auth/signout/route.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/signup/route.ts`, `src/app/api/auth/session/route.ts`, `src/app/api/auth/password-reset/route.ts`, `src/app/api/auth/resend-verification/route.ts`, `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/lib/server/auth-helpers.ts`, `src/lib/services/auth-service.ts` |
| Google OAuth | `src/app/api/auth/google/route.ts`, `src/components/auth/auth-view.tsx` |
| Admin authorization | `src/app/admin/layout.tsx`, `src/app/admin/notifications/layout.tsx`, `src/app/api/admin/notifications/route.ts`, `src/app/api/admin/users/route.ts`, `src/app/admin/page.tsx`, `src/app/admin/users/page.tsx`, `src/lib/server/api.ts` (requireAdmin/requireDeveloper) |
| Database/migrations | 21 migration files in `supabase/migrations/` (see narrowed scope file for exact auth-related subset). |
| Proxy / middleware | `src/proxy.ts`, `next.config.ts` |
| UI / layout | All `src/app/**/*.tsx`, `src/components/**/*.tsx` |
| Tests | All test files (unit, integration, e2e) |

### Files to exclude and why

| File | Exclusion reason |
|---|---|
| `.next/` directory | Build artifacts; not source. |
| `pnpm-lock.yaml`, `package-lock.json` | Lockfile changes may differ per environment. |
| `.env.local` | Local secrets; must not be committed. |
| `test-results/` | Test output; not part of release. |
| `PHASE*.md` reports | Phase-internal documentation. |
| Any file with `.pem`, `.key`, `secret`, `token`, `AKIA`, `ghp_`, `AIza` patterns | No secret files found; all clean. |
| Uncommitted work on AI agent code, project features, UI enhancements that are not part of auth release scope. | Keep separate; do not bundle into auth release. |

### Required migrations (execution order)

1. `20261217000000_initial_schema.sql` — initial tables (already in production `7059cc9`).
2. `20261218000000_multi_user_platform.sql` — profiles, project_members, project_submissions, RLS, triggers, helper functions. **Must run after initial schema.**
3. `20261218091230_initial_schema.sql` — same content as `20261217000000_initial_schema.sql`; skip if already applied.
4. `20261218091257_multi_user_platform.sql` — enhanced profiles, project_members, triggers, `handle_new_user`. **Must run after 20261218000000.**
5. `20261218091337_multi_user_platform_completion.sql` — completion migrations (read-only review).
6. `20261218091358_security_hardening.sql` — profiles RLS, corrections.
7. `20261218091401_security_corrections.sql` — further RLS and policy fixes.
8. `20261219000000_security_hardening.sql` — further RLS.
9. `20261219000001_security_corrections.sql` — further RLS and policy fixes.
10. `20261219000002_admin_project_visibility.sql` — admin project visibility policies.
11. `20261221000000_workflow_integrity.sql` — workflow integrity functions.
12. `20261221000001_submit_resubmission_states.sql` — submission states.
13. `20261221172337_restore_missing_staging_policies.sql` — restore staging policies.
14. `20261221172219_restore_missing_staging_policies.sql` — empty (no-op).
15. `20261222000000_production_readiness.sql` — role management, admin_set_user_role, production readiness.
16. `20261223000000_submission_insert_hardening.sql` — submission insert hardening.
17. `20261223000001_function_least_privilege.sql` — least-privilege functions.
18. `20261223000002_function_correct_privilege.sql` — correct privilege functions.
19. `20261224000000_submit_resubmission_fix.sql` — submission resubmission fix.
20. `20261224000001_submit_resubmission_fix.sql` — resubmission fix variant.
21. `20261224000002_revoke_public_from_core_workflow_rpcs.sql` — revoke public from core RPCs.
22. `20261224000003_revoke_authenticated_from_trigger_function.sql` — revoke authenticated from trigger function.

- Migration files use a mix of operations: `CREATE TABLE`, `CREATE POLICY`, `CREATE OR REPLACE FUNCTION`, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, `DROP POLICY IF EXISTS`, `DROP TRIGGER IF EXISTS`, `DROP CONSTRAINT IF EXISTS`, and `REVOKE ... FROM public/authenticated`. No `DROP TABLE` or `TRUNCATE` was found. Some migrations intentionally revoke function execute permissions as security hardening.

### Known blockers

1. **Vercel SSO protection** on all deployments blocks public access to production. Must be configured or disabled for the production domain to be reachable.
2. **Production runs commit `7059cc9`** which has no auth implementation. All new auth code is uncommitted on `feature/premium-frontend`. Local changes must be committed/merged and deployed before any production release.
3. **Google OAuth** is BLOCKED until a real Google authorization and callback succeeds. Supabase Google provider configuration and Google Cloud Console settings are unverified and not configured in this environment.
4. **`NEXT_PUBLIC_APP_URL`** is not set in Vercel production. Redirects use the request host; if omitted, production domain is not guaranteed.
5. **Supabase production dashboard** settings (Site URL, Redirect URLs, Google provider) are unverified and cannot be set through code alone.
6. **Google Cloud Console** settings (authorized origins, redirect URIs, scopes, consent screen) are unverified and not configured.
7. Vercel SSO protection currently blocks public access to the production site at `https://briefly-ai-workspace.vercel.app`.

### Suggested commit structure

| Commit | Contents |
|---|---|
| `auth-impl` | All auth API routes, OAuth callback/signout, auth helpers, auth-service, login/signup pages, admin layouts, proxy middleware. |
| `supabase-migrations` | 21 migration files (see narrowed scope file; not all are auth-related). |
| `google-oauth` | Google provider configuration docs, Google Cloud setup notes (not credentials). |
| `admin-dashboard` | Admin page, notifications dashboard, user roles, review queue. |
| `ui-polish` | UI enhancements, responsive design, brand updates (optional, separate PR). |
| `tests` | Unit and e2e tests for auth, OAuth, admin authorization. |

Each commit should pass `pnpm test` and `pnpm exec tsc --noEmit` before PR merge.

### Pull request description (template)

```
## Summary
Prepare Briefly AI for production release with Google OAuth, admin dashboard, and Supabase multi-user platform.

## Changes
- Auth API routes and server-side session management
- Google OAuth provider integration (configuration required in Supabase/Google Cloud)
- Admin dashboard with role-based access control
- Database migrations for profiles, RLS, project workflow
- UI pages: login, signup, dashboard, admin pages
- Bug fixes and responsiveness improvements

## Testing
- Unit: 65/65 passed
- TypeScript: exit 0
- Local e2e (synthetic accounts): auth 5/5, admin 4/4 (9 total)
- Production build: successful

## Manual actions required (after merge and deploy)
1. In Vercel: set NEXT_PUBLIC_APP_URL=https://briefly-ai-workspace.vercel.app (production)
2. In Supabase (project krrtxlmtxzgakmsxttii): set Site URL and allowed redirect URLs
3. In Supabase: enable Google provider, add Client ID and Secret
4. In Google Cloud: set authorized origins/redirect URIs, scopes, publish consent screen
5. Adjust Vercel SSO protection for production access
6. Run real Google OAuth test with authorized test account

## Rollback
If issues are found, revert to commit 7059cc9 (previous production state).
```

### Exact deployment sequence (do not execute)

1. Commit local changes to `feature/premium-frontend` with descriptive messages.
2. Create a Pull Request targeting `main`.
3. Request code review. Ensure all reviewers approve.
4. After PR merge, `main` now contains the new commit.
5. In Vercel: trigger a new production deployment from the updated `main` branch.
6. In Vercel production settings: add `NEXT_PUBLIC_APP_URL=https://briefly-ai-workspace.vercel.app` (environment variable, production scope only).
7. In Supabase Dashboard (project `krrtxlmtxzgakmsxttii`):
   - Set Site URL to `https://briefly-ai-workspace.vercel.app`.
   - Add allowed redirect URLs: `https://briefly-ai-workspace.vercel.app/auth/callback` and `http://localhost:3000/auth/callback`.
   - Enable Google provider and enter Google Client ID and Client Secret.
8. In Google Cloud Console for Briefly AI project:
   - Set Authorized JavaScript origins to `https://briefly-ai-workspace.vercel.app`.
   - Set Authorized redirect URIs to `https://krrtxlmtxzgakmsxttii.supabase.co/auth/v1/callback`.
   - Set scopes to `openid email profile`.
   - Complete OAuth consent screen audience and publishing.
9. In Vercel: adjust SSO protection setting so the production domain is publicly reachable (or configure authorized SSO users).
10. Run `pnpm build` to verify production build.
11. Run `pnpm test` to verify all tests pass.
12. Conduct a manual real Google OAuth flow test with an authorized test account.
13. If all steps pass, the release candidate is ready. If any step fails, revert and debug before proceeding.

## 5. Strict Rules Compliance

- ✅ No commit, push, merge, or deployment performed during this audit.
- ✅ No production database modifications.
- ✅ No production migrations executed.
- ✅ No changes to Vercel SSO protection (only inspected).
- ✅ No changes to OAuth credentials (only inspected config requirements).
- ✅ No overwriting or discarding uncommitted work on `feature/premium-frontend`.
- ✅ No real email sending or project submission.
- ✅ No secrets exposed or printed.

## Conclusion

The release is NO-GO for production deployment until all blockers are resolved. Code review is GO for the corrected report.

**Production currently runs commit `7059cc9`** which has no auth implementation. All new auth code is uncommitted on `feature/premium-frontend`.

**Remaining blockers:** Vercel SSO protection on production, unverified Google OAuth configuration, unverified Supabase production settings, undone migration to `main`, and no real Google authorization/callback test performed.

Code-review GO: correct the report, narrow the release scope to auth/admin files only, and prepare a pull request for review.

**Wait for approval before changing anything.**