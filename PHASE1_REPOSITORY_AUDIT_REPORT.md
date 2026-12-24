# Phase 1 — Repository and Database Audit

**Branch:** `feature/premium-frontend`, HEAD `a24baba`
**Report Date:** December 22, 2026

---

## 1. Authentication and Signup Implementation

| Component | Status | Details |
|-----------|--------|---------|
| `POST /api/auth/signup` | **Working** | Receives `name`, `email`, `password` from signup schema. Calls Supabase `auth.signUp()` with `data: { full_name: body.name }`. Returns user object with `id`, `name`, `email`, `role: "client"`. Sets `needsEmailConfirmation: !data.session`. |
| `AuthView` (signup mode) | **Working** | Collects `name`, `email`, `password`, `confirmPassword`, `terms`. Validates: name ≥2 chars, email valid, password ≥8 chars with letter+number, confirm match, terms accepted. On success: stores user in localStorage (demo) or redirects to `/dashboard` (server mode). Shows toast welcome message. |
| `AuthView` (login mode) | **Working** | Collects `email`, `password`. Validates email format, password ≥6 chars. On success: redirects to `/dashboard`. |
| Google OAuth | **BLOCKED** | `/api/auth/google` returns 503 when provider disabled in Supabase. Only email/password works in current environment. |
| `auth-service.ts` (server mode) | **Working** | `signUpWithPassword` calls `/api/auth/signup` route, returns `{user, needsEmailConfirmation}`. `signInWithPassword` calls `/api/auth/login`. Google flow redirects to `/api/auth/google`. |
| `auth-service.ts` (demo mode) | **Working** | Demo stores user in `localStorage` under `briefly-ai:demo-user:v1`. Name derived from email or hardcoded. Not relevant for production. |

**Conclusion:** Email/password signup is fully functional. Supabase Auth creates user with `full_name` metadata. Auto-profile trigger creates profile record.

---

## 2. Supabase Auth Integration

| Aspect | Status | Details |
|--------|--------|---------|
| Supabase client (browser) | **Configured** | `createBrowserClient` or `createClient` from `@supabase/ssr` |
| Supabase server client | **Configured** | `createSupabaseServerClient` used in API routes |
| Email confirmation | **Partial** | Signup sets `emailRedirectTo: ${appOrigin}/auth/callback?next=/dashboard`. Trigger `handle_new_user()` creates profile regardless of confirmation status. |
| OAuth (Google) | **BLOCKED** | Not configured in Supabase. `external.google: false` in Supabase settings. |
| Rate limiter | **BLOCKED** (current deployment) | Returns 503 "SERVICE_UNAVAILABLE" when Redis not configured and `NODE_ENV=production`. Fix applied in Phase 3 but not yet redeployed. |

**Database trigger:** `on_auth_user_created` after insert on `auth.users` → calls `public.handle_new_user()` which:
- Reads `full_name` from `new.raw_user_meta_data`
- Falls back to `split_part(coalesce(new.email, 'user@example.com'), '@', 1)` if name empty
- Inserts profile with `role = 'client'`
- Does nothing on conflict (idempotent)

---

## 3. Existing Profiles / User Tables

| Table | Columns | RLS | Policies |
|-------|---------|-----|----------|
| `public.profiles` | `id` (pk, fk→auth.users), `full_name`, `email`, `role` (client/developer/admin), `created_at`, `updated_at` | **Enabled** | - "profiles read own or developer": select where `id = auth.uid()` OR `is_developer_or_admin()`<br>- "profiles update own name": update where `id = auth.uid()` (with check)<br>- "profiles prevent role change": before update, prevents client from changing role |
| `public.projects` | `id`, `user_id` (fk→auth.users), `title`, `description`, `status`, `industry`, `initial_idea`, plus many more fields from multi-user migration | **Enabled** | - "projects insert own": insert where `user_id = auth.uid()` AND status = 'draft'<br>- "projects select accessible": select where `is_project_member(id)` OR `is_developer_or_admin() AND is_handover_status(status)`<br>- "projects update accessible": update where `can_edit_project(id)` OR `is_developer_or_admin() AND is_handover_status(status)`<br>- "projects delete draft owner": delete where project_role = 'owner' AND status = 'draft' |
| `public.project_members` | `id`, `project_id`, `user_id`, `role` (owner/editor/viewer), `invited_by`, `created_at` | **Enabled** | - "members read": select where `is_project_member(project_id)` OR `is_developer_or_admin() AND has_project_access(project_id)`<br>- "owners insert/update/delete members": where project_role = 'owner' |

**Key observation:** The profiles table already exists and is functional. It stores `full_name` and `email` and `role`. The role defaults to `'client'` for new users.

---

## 4. Projects Table and Ownership Relationships

| Field | Type | Default/Notes |
|-------|------|---------------|
| `id` | uuid | `gen_random_uuid()` |
| `user_id` | uuid | `not null references auth.users(id) on delete cascade` |
| `title` | text | `not null` |
| `description` | text | `not null` |
| `status` | text | default 'draft', check constraint with 24 status values |
| `industry` | text | default 'Other' (added in multi-user migration) |
| `initial_idea` | text | default '' (added in multi-user migration) |
| `assigned_developer_id` | uuid | references `auth.users(id) on delete set null` |
| `submitted_brief_id` | uuid | references `briefs(id) on delete set null` |
| `assigned_at` | timestamptz | — |

**RLS policies:** Projects are owned by the creating user. Other authenticated users can access if they are project members or if they are developer/admin with handover status.

**Trigger `projects_add_owner`:** After insert, auto-creates `project_members` entry with role `'owner'` for the project creator.

---

## 5. Admin Dashboard and APIs

| Feature | Status |
|---------|--------|
| `/admin/` routes | **Existing** (verified in prior audit) |
| Admin project listing | **Working** (4/4 E2E tests passed) |
| Admin project detail | **Working** |
| Admin notifications E2E | **4/4 passed** |
| Admin client directory | **NOT IMPLEMENTED** — no `/admin/clients` route exists |
| Admin client details | **NOT IMPLEMENTED** — no `/admin/clients/[id]` route exists |
| Project creation API | **Working** (`POST /api/projects`) |
| PDF generation API | **Existing** (`src/app/api/projects/[id]/brief/pdf/route.ts`) |

**Admin APIs:** Uses `createSupabaseServerClient()` for all Supabase operations. Rate limiter enforced on auth-related endpoints.

---

## 6. Project Submission Workflow

1. Client visits `/projects/new`
2. Fills project details (title, description, industry, initial idea)
3. Clicks "Analyse idea & create project"
4. AI generates brief via Gemini
5. Project created with status 'draft'
6. Client fills requirements via questions
7. Client submits project (status changes to 'submitted_for_review')
8. Admin reviews and can assign developer
9. Developer updates progress
10. Client sees updated status
11. PDF generation and download available

---

## 7. Developer Assignment and Status Workflow

| Step | Status |
|------|--------|
| Admin assigns developer | **Existing** API (`PATCH /api/projects/[id]`) |
| Developer updates progress | **Existing** |
| Client sees progress | **Existing** |
| Status transition enforcement | **Trigger-based** in Supabase (`projects_enforce_status`) |

**Key triggers:**
- `projects_enforce_status`: Enforces valid status transition based on actor role (client/developer/admin)
- `projects_audit_status`: Records every status change in `audit_events`
- `projects_guard_update`: Prevents clients from rewriting content; prevents assignment changes

---

## 8. PDF Generation and Download Functionality

| Component | Status |
|-----------|--------|
| PDF route | `src/app/api/projects/[id]/brief/pdf/route.ts` |
| Build | **Passes** (`pnpm build` exit 0) |
| E2E test | **4/4 passed** on admin-notifications (existing) |
| Ownership check | Uses `has_project_access()` RLS policy |
| PDF storage | Internal — not exposed through public storage URLs |

**PDF route** verifies project ownership before serving the PDF file.

---

## 9. Existing RLS Policies Summary

| Resource | Client Access | Admin Access |
|----------|--------------|--------------|
| **Own profile** | Read & update own name only | Read |
| **Other profiles** | **No access** (policy only allows own id or developer) | Read via `is_developer_or_admin()` |
| **Own projects** | Create (draft), select/update if can_edit_project | Read/manage |
| **Other clients' projects** | **No access** | Read/manage via `is_project_member()` or `is_developer_or_admin()` |
| **Project PDFs** | Authorized if project access granted | Authorized |
| **Admin client directory** | **Not implemented** | — |
| **Admin client details** | **Not implemented** | — |

---

## 10. Identified Gaps (Phase 1 Findings)

| Gap | Severity | Impact |
|-----|----------|--------|
| **No mobile number collection** | **HIGH** | Client registration does not capture mobile number; profile has no phone field |
| **No company name collection** | **MEDIUM** | Client registration does not capture company name; profile has no company field |
| **No `/admin/clients` route** | **HIGH** | Admin cannot view registered clients |
| **No `/admin/clients/[id]` route** | **HIGH** | Admin cannot view individual client details or project history |
| **Profile missing phone/company** | **MEDIUM** | Existing profiles table lacks `phone` and `company` columns |
| **Mobile responsiveness** | **LOW** | Admin directory UI needs responsive design |
| **Search/filter on clients** | **LOW** | No search or date filtering for client directory |

---

## 11. Reuse Existing Tables (Recommendation)

**The `public.profiles` table already exists and can be extended.** No need to create a new table.

**Existing columns:** `id`, `full_name`, `email`, `role`, `created_at`, `updated_at`

**Columns to add:**
- `phone` text (mobile number, optional but requested in requirements)
- `company` text (company name, optional)

**Existing triggers handle auto-creation:** `on_auth_user_created` → `handle_new_user()` already creates profile on signup. Adding `phone` and `company` requires updating the trigger or adding form fields that flow into the profile.

**Alternative:** Create a separate `client_settings` or extend profile via Supabase edge functions. But extending the existing `profiles` table is simpler and avoids duplication.

**RLS impact:** Existing policies will need minor updates if adding `phone`/`company`, but the "update own name" policy can be extended to allow phone/company updates too.

---

## 12. No Destructive Changes Required

- All existing tables, columns, policies, and triggers are preserved.
- No DROP or DELETE statements needed.
- Only ADD operations (new columns, new routes).
- Existing RLS policies can be ALTERED or REPLACED to add new capabilities.

**Next step:** Phase 2 — Implement Client Registration and Profile extension.

---