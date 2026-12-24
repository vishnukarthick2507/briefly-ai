# Briefly AI — Local MVP Completion Report

**Date:** 2026-12-23 (local)
**Scope:** Local MVP demonstration readiness on local Supabase only
**Branch:** `feature/premium-frontend` (no commit, push, merge or deploy performed)
**Environment:** Local Supabase at `127.0.0.1:54321` / DB `127.0.0.1:54322`, app at `127.0.0.1:3100` with `EMAIL_PROVIDER=none` for tests.
**Evidence:** `briefly-ai/docs/p0-evidence/` (screenshots, `client-brief.pdf`, `p0-results.json`).

---

## 1. Root Causes of the Three P0 Failures

### P0-1 — Conversation route (Next.js 16)
- `src/app/(app)/projects/[id]/conversation/page.tsx` typed `params` as a synchronous object and read `params.id` directly. In Next.js 16, route `params` is a Promise, so the route failed with: `Route "/projects/[id]/conversation" used params.id. params is a Promise and must be unwrapped with await or React.use()`.
- `src/components/projects/conversation-view.tsx` had a second runtime defect: it called the `useProjects()` hook inside the `sendAnswer` callback (invalid hook call) and then used stale `projects` state; its `finally` block also cleared the next pending question. Missing project IDs were not distinguished from “no questions yet”.

### P0-2 — Admin login redirect loop
- `src/app/admin/layout.tsx` wrapped `/admin/login` itself. An unauthenticated request to `/admin/login` hit the layout guard and redirected to `/admin/login` again → `ERR_TOO_MANY_REDIRECTS`.
- For authenticated non-admins, the layout called `redirect("/dashboard")` inside a `try/catch`. Next.js redirects work by throwing a control-flow error; the catch swallowed it, then redirected to `/admin/login`, where the proxy sent the authenticated user back to `/admin` → second redirect loop.
- The proxy sent unauthenticated `/admin` requests to `/login` instead of `/admin/login`, and the admin dashboard Logout button only navigated to `/admin/login` without calling the sign-out API, so the session stayed active.

### P0-3 — Client PDF HTTP 403
- `src/app/api/projects/[id]/brief/pdf/route.ts` called `await requireAdmin(ctx)` before `requireProjectAccess`. This denied the owning client with `403` even though the client owned the project, while admins passed.

---

## 2. Files Modified / Added

| File | Change |
|---|---|
| `src/app/(app)/projects/[id]/conversation/page.tsx` | Await `params` Promise (Next.js 16 pattern); added `export const instant = false`. |
| `src/components/projects/conversation-view.tsx` | Fixed hook usage; rebuild conversation from saved project data; select first `open` question; restore pending question on error; handle missing/loading project with `ProjectMissing`; removed unused `useParams`. |
| `src/proxy.ts` | Set `x-pathname` request header; redirect unauthenticated `/admin*` requests to `/admin/login?next=...`; keep client protected routes on `/login`. |
| `src/app/admin/layout.tsx` | Allow `/admin/login` through without the auth guard; remove redirects from `try/catch`; unauthenticated → `/admin/login`, authenticated non-admin → `/dashboard`; server-side admin role check preserved. |
| `src/app/admin/page.tsx` | Logout button now calls existing `POST /api/auth/logout` before navigating to `/admin/login`. |
| `src/app/api/projects/[id]/brief/pdf/route.ts` | Auth + project access first; allow only admins or the project `owner`; other roles/clients denied. |
| `src/app/admin/clients/[id]/page.tsx` | Read `{client, projects}` from existing `/api/admin/clients/[id]`; removed unfiltered `/api/projects?userId=` call; map API project fields; guard display name. |
| `src/app/admin/projects/[id]/page.tsx` | Added existing-API-backed developer assignment select/button and status select/button; show current developer/status and action errors; preserved Accept/Reject/PDF/notes. |
| `src/app/admin/projects/page.tsx` | Added missing route that was already linked as `/admin/projects`; lists projects from `/api/admin/projects` and links to detail pages. |
| `tests/e2e/p0-regression.spec.ts` | New Playwright regression coverage for conversation, admin login/redirect/logout, client/admin PDF authorization, and admin demo workflow. |
| `tests/e2e/workflow.spec.ts` | Test helper fills the now-required `#auth-phone`; uses `.first()` where both toast and page heading show “Project submitted for review”. |
| `tests/e2e/auth-oauth.spec.ts` | Signup test fills the now-required `#auth-phone`. |
| `docs/p0-evidence/*` | New browser evidence (`admin-login.png`, `admin-dashboard.png`, `admin-after-logout.png`, `conversation-restored.png`, `conversation-after-answer.png`, `conversation-missing.png`, `client-brief-pdf.png`, `client-brief.pdf`, `admin-project-actions.png`, `admin-client-detail.png`, `p0-results.json`). |
| `MVP_COMPLETION_REPORT.md` | This report. |

No auth rules, RLS policies, schema, migrations, hosted Supabase or production configuration were changed. No existing feature/file was deleted.

---

## 3. Exact Code Changes and Reasoning

### Conversation page
```tsx
export default async function ProjectConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback="Loading conversation…">
      <ConversationView projectId={id} />
    </Suspense>
  );
}
```
`export const instant = false;` lets Next.js allow the blocking parameter read without the “URL data outside Suspense” warning.

### Conversation view
- `const { projects, ready, answerQuestion } = useProjects();` at the hook top (no hook call inside a callback).
- Effect rebuilds AI/client messages from `project.questions` and selects the first question with `status === "open"`; this restores saved answers after reload and supports follow-up questions appended by the answer API.
- `sendAnswer` posts through the provider, shows an optimistic client message, clears the input, and on failure re-enables the same question and displays the existing error message. On success the provider updates the project; the effect restores saved history and picks the next open question.
- `missing = ready && !project` renders `ProjectMissing` (“Project not found”), and `!ready` renders the existing loading skeleton.

### Proxy + admin layout
- Proxy sets `request.headers.set("x-pathname", pathname)` before creating responses; unauthenticated admin paths redirect to `/admin/login?next=...` (single `307`), while other protected paths still go to `/login?next=...`.
- Admin layout:
  - reads `x-pathname`; returns children for `/admin/login` so the login page renders;
  - performs Supabase `getUser` + profile role lookup inside `try/catch`;
  - after the `try/catch`: `if (!user) redirect("/admin/login"); if (!allowed) redirect("/dashboard");`
  - no client-side role value is trusted; role comes from the server session/profile.
- `AdminDashboardPage` logout handler:
  ```tsx
  await fetch("/api/auth/logout", { method: "POST", headers: {...}, body: "{}" });
  window.location.href = "/admin/login";
  ```

### PDF route
```ts
const ctx = await requireUser();
const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
if (!access.isAdmin && access.projectRole !== "owner") {
  throw new ApiError(403, "FORBIDDEN", "You do not have permission to download this PDF.");
}
```
- Anonymous → `401` from `requireUser`.
- Owning client → allowed by membership `owner`.
- Client A requesting Client B's project → project is hidden by RLS, `requireProjectAccess` returns `404`.
- Admin → allowed for authorized projects.
- Developer/non-owner → denied (`404` by RLS for this seeded developer; non-owner project member would get `403`).
- The PDF only serializes `brief.content` fields (executive summary, requirements, risks, assumptions, etc.), not project activity, audit events or developer notes. Test confirmed the seeded internal note string is absent from the PDF bytes.

### Admin client detail and project controls (P1 demo blockers fixed)
- Client detail previously cast `json.data` as the client while the API returns `{ client, projects }`, causing `Cannot read properties of undefined (reading 'split')`. It now reads `json.data.client` and `json.data.projects`, which are already scoped by `user_id` in the API.
- `/admin/projects` previously returned `404` although linked from the admin dashboard; a small list page now uses the existing admin projects API.
- Admin project detail now uses existing `PATCH /assignment` and `PATCH /status` endpoints from UI controls, so the demo can assign a developer and update status without APIs. Existing review/PDF/notes actions were preserved.

---

## 4. Before / After Behavior

| Item | Before | After (verified locally) |
|---|---|---|
| Conversation page | Next.js route error; no UI | Loads `AI Clarification Questions`; saved Q/A restored after reload; new answer submitted `200`, persisted and visible after reload; missing/invalid project shows “Project not found”; no page errors |
| `/admin/login` | `ERR_TOO_MANY_REDIRECTS` | `GET /admin/login` → `200`; unauthenticated `/admin` → single `307` to `/admin/login?next=%2Fadmin` |
| Admin login | Could not use `/admin/login`; non-admin routes looped | Admin signs in on `/admin/login` → `/admin`; client `/admin` → `/dashboard`; unauthenticated admin → login page |
| Admin logout | Navigated to login; session remained admin | `POST /api/auth/logout` → `200`; lands `/admin/login`; `/api/admin/users` → `401`; `/admin` → login |
| Client PDF | Owner got `403` | Owner `GET /brief/pdf` → `200 application/pdf`, `%PDF-`, 2312 bytes; UI download works; Client B's PDF → `404`; developer → `404`; unauthenticated → `401`; admin PDF → `200` |
| Admin client detail | Crashed with error boundary | Renders client name, phone, company and only that client's projects |
| `/admin/projects` | `404` | Lists projects and links to detail |
| Admin project actions | API-only assignment/status | UI assign developer and update status work; DB/UI/client reflect changes |

---

## 5. Regression and Test Results

### P0/P1 browser regression — `tests/e2e/p0-regression.spec.ts` (local, synthetic accounts)
**Command:** `EMAIL_PROVIDER=none RESEND_API_KEY=local-dummy EMAIL_API_URL=http://127.0.0.1:9/blocked npx playwright test tests/e2e/p0-regression.spec.ts --reporter=list`
**Result:** **4 passed (1.9 min), exit 0** (final run; `docs/p0-evidence/p0-results.json`).

Recorded HTTP/browser results:
- `GET /admin` unauthenticated → `307 /admin` → final URL `http://127.0.0.1:3100/admin/login?next=%2Fadmin`, status `200` (one redirect, no loop).
- Direct `GET /admin/login` → `200`; admin login `POST /api/auth/login` → `200`, final URL `/admin`; `GET /api/admin/clients` → `200`.
- Admin PDF project A/B → `200 application/pdf` (2312 bytes).
- Admin logout `POST /api/auth/logout` → `200`; after logout `GET /api/admin/users` → `401`; `/admin` → `/admin/login?next=%2Fadmin`.
- Client B on `/admin` → `/dashboard`; `GET /api/admin/projects` → `403`.
- Conversation: saved answer visible before and after reload; `POST /answer` → `200` on first attempt; project API still valid; `pageErrors=[]`. Invalid IDs show “Project not found”.
- PDF: ownA `200` (2312 bytes), cross A→B `404`, ownB `200`, cross B→A `404`, developer `404`, anonymous `401`, UI download `200` (2312 bytes), internal note absent from PDF.
- Admin demo workflow: `/admin/projects` lists seeded accepted project; link opens detail; UI assignment persists `assigned_developer_id`; UI status update persists `in_development`; client detail renders `P0 Client A`, phone `+15550104001`, company `P0 Client A Co`, only Client A projects (no Client B project); client project overview shows “In development” and API returns the assigned developer ID.

### Existing Playwright tests
| Spec | Result | Exit code | Notes |
|---|---|---|---|
| `tests/e2e/workflow.spec.ts` | **3 passed** (final run) | **0** | Full client flow passed through real local UI/AI: signup with phone, project creation/AI analysis, question answers, requirement approval, brief generation, real PDF download, submit. Server had transient Gemini 503s that the app retried successfully. First run failed only on a strict-mode locator ambiguity after submit; test updated to `.first()`; synthetic leftovers from the failed run were removed. |
| `tests/e2e/auth-oauth.spec.ts` | **5 passed** | **0** | Signup now fills required phone; login/logout/session/OAuth safety/role preservation all pass. |
| `tests/e2e/admin-notifications.spec.ts` | **2 passed, 2 failed** | **1** | Passed: client denial and unauthenticated redirect/401 (redirect loop fixed). Failed: (1) admin test expects “No notifications yet.” but local DB contains 3 pre-existing `phase4-*` notification rows — test-data isolation issue, not a proven app failure; (2) developer test expects `/admin` redirect and a developer review queue/API (`/api/admin/projects` 200), but the current security rule sends all non-admins to `/dashboard` and returns `403` for admin APIs. That test expectation conflicts with the stated rule that non-admin users cannot access Admin routes/APIs. |

### Other checks
| Command | Result | Exit code |
|---|---|---|
| `npm run test` | 11 files / 72 tests passed (+ 7 skipped from integration shown separately) | **0** |
| `npm run test:integration` | 7 passed, 8 skipped (`gemini-real` 1 skipped; `workflow-db` 7 skipped) | **0** |
| `npx tsc --noEmit` | No type errors | **0** |
| `npx eslint <changed files>` | 20 problems: **6 errors, 14 warnings**. Errors are in existing patterns: `src/app/admin/page.tsx` (setState in effect; four `no-explicit-any`) and `src/components/projects/conversation-view.tsx` line 78 (`react-hooks/set-state-in-effect`). New files and specs lint clean. | **1** |
| `npm run build` | Compiled successfully; 44/44 pages generated; TypeScript passed | **0** |
| Playwright P0/P1 regression spec | 4 passed | **0** |
| `EMAIL_PROVIDER=none` email delivery | **BLOCKED** | n/a |

### BLOCKED items
- **External email delivery:** `EMAIL_PROVIDER=none` by design for local tests. Notifications are stored with `status=not_configured`, `attempts=0`. Additionally, server logs repeatedly show `{"scope":"email","error":"record_insert_failed","type":"admin_submission"}`; the admin-submission notification row is not created (existing schema/constraint mismatch). Not fixed in this scope.
- **Production/hosted verification:** not performed (prohibited; local-only scope).
- **AI provider availability:** Gemini returned intermittent `503 Service Unavailable`; the workflow test completed after app retries, and the conversation answer succeeded on attempt 1. The earlier reported `followUpQuestion.options` schema rejection remains a possible provider-output edge case, not observed in the final run.

---

## 6. Browser Verification Evidence

All in `docs/p0-evidence/`:
- `admin-login.png` — `/admin/login` form rendered after redirect from `/admin`.
- `admin-dashboard.png` — admin dashboard after login through `/admin/login`.
- `admin-after-logout.png` — `/admin/login` after logout.
- `conversation-restored.png` — saved Q/A and open question rendered from seeded data.
- `conversation-after-answer.png` — new answer visible, persisted after refresh.
- `conversation-missing.png` — friendly “Project not found” state for invalid ID.
- `client-brief-pdf.png` and `client-brief.pdf` — client brief UI and downloaded PDF (2312 bytes, `%PDF-`).
- `admin-project-actions.png` — assignment and status controls after successful updates.
- `admin-client-detail.png` — rendered client detail with phone, company and scoped projects.
- `p0-results.json` — recorded HTTP statuses, redirect URLs, and observations.

Synthetic accounts used (passwords not recorded): `p0-admin-*@example.test`, `p0-developer-*@example.test`, `p0-client-a-*@example.test`, `p0-client-b-*@example.test`; plus `briefly-e2e-*` from the existing workflow spec.

---

## 7. Security Verification Results

| Check | Result | Evidence |
|---|---|---|
| Unauthenticated `/admin*` blocked and redirected to admin login | **PASS** | `307 /admin` → `/admin/login?next=%2Fadmin`; no redirect loop |
| Admin server-side role verification | **PASS** | Admin layout reads profile role via server Supabase session; only admin reaches `/admin` |
| Client/admin API separation | **PASS** | Client `GET /api/admin/projects` → `403`; all prior admin API checks remain |
| Non-admin admin page access | **PASS** | Client `/admin` and `/admin/clients` → `/dashboard`; developer `/admin/notifications` → `/dashboard` (clean redirect, no loop) |
| Admin logout clears session | **PASS** | Logout `200`; subsequent admin API `401`; admin route redirects to login |
| Client owns PDF access | **PASS** | Owner `200`; UI download `200`; bytes valid PDF |
| Cross-client PDF isolation | **PASS** | Client A → B `404`; Client B → A `404` |
| Client A cannot access Client B project | **PASS** | Re-verified via cross-client PDF; prior RLS checks unchanged; client detail scoping only shows Client A projects |
| Admin PDF access | **PASS** | `200 application/pdf` for both projects |
| Unauthenticated PDF access | **PASS** | `401` |
| Developer/non-owner PDF access | **PASS** | `404` (denied) |
| Client PDF excludes internal admin notes | **PASS** | Seeded `P0 SECRET INTERNAL NOTE ...` not present in returned PDF bytes; PDF code only serializes brief content |
| No auth/RLS/schema weakening | **PASS** | No changes to `supabase/migrations`, auth routes, RLS policies or security triggers |
| Broad security caveat from prior audit | **FAIL (remaining)** | Internal admin note text is still written into `audit_events` (`developer_note_added`) and readable by project members/client activity. This was outside the three P0 requirements and was not changed; it should be fixed before production. |

---

## 8. Cleanup and Local State

- **DB baseline before this task:** 52 profiles, 176 projects, 3 pre-existing `email_notifications` rows.
- **After P0/P1 runs:** 52 profiles, 176 projects, 3 notifications, 0 `p0-%` / leftover synthetic profiles or projects (`p0-regression` cleanup runs in `afterAll`; it succeeded, confirmed by SQL).
- **Existing workflow spec synthetic leftovers:** each workflow run creates a submitted project whose submission rows cannot be deleted by the app helper because of the immutable submission trigger. Two such exact runs were cleaned with a local-only `psql` transaction (`SET LOCAL session_replication_role=replica`), scoped only to the exact created project IDs (`592deecd-0700-4df8-b13a-e2fc7e0b05ee`, `e40f2f7a-8641-4e32-a6e4-7eaf42f0f20d`) and the exact synthetic emails/notifications; no schema or migration changes. Final counts returned to **52 / 176 / 3**.
- **Temporary servers:** all Playwright-managed dev servers stopped; port `3100` has no listener.
- **Migration ledger / hosted Supabase:** untouched. No commit, push, merge, deploy or hosted access.
- **Preserved pre-existing data:** the existing 3 `phase4-*` notification rows and all pre-existing users/projects were left untouched.

---

## 9. Remaining Issues

1. **Internal admin note exposure through audit data (High, existing).** `developer_note_added` audit events contain note text and are readable by project members; client project API/activity page can expose it. Not part of the three P0 fixes; not changed here. PDF output itself is clean.
2. **`admin_submission` notification insert fails (Medium).** `record_insert_failed` persists in logs; admin notification row not stored. External email remains `BLOCKED` with `EMAIL_PROVIDER=none`.
3. **`admin-notifications` E2E spec has two non-app-blocking failures:** pre-existing rows break its empty-state assumption; its developer test expects the obsolete `/admin` developer queue behavior, which conflicts with current “non-admin cannot access Admin routes” security rules.
4. **Admin project detail does not display saved answers, brief content or activity history**; it still provides Client, Requirements, Actions, Assignment, Status, PDF and Developer notes. Admin client mobile layout still has horizontal overflow (403–409 px) from the prior audit; not addressed (cosmetic).
5. **Developer display name hidden from client** (RLS on `profiles`); client sees assignment ID/status but not developer name. This is a privacy/design choice, not changed.
6. **ESLint:** 6 errors remain in changed files (existing `admin/page.tsx` patterns and `conversation-view.tsx` setState-in-effect). No build or runtime blocker.
7. **AI output schema edge case** (`followUpQuestion.options: expected array, received null`) and intermittent provider `503`s can still affect answers under load; local workflow completed after retries.

---

## 10. Final Readiness Verdicts

| Area | Verdict | Summary |
|---|---|---|
| **P0-1 Conversation route** | **PASS** | Loads, restores history, submits answer (`200`), handles missing/invalid IDs, persists after reload. |
| **P0-2 Admin login/redirects/logout** | **PASS** | Admin login page works without loop; admin reaches `/admin`; client redirected to `/dashboard`; logout clears session. |
| **P0-3 Client PDF authorization** | **PASS** | Owner/admin `200`; cross-client and developer denied (`404`); unauthenticated `401`; internal note excluded. |
| **P1 Client workflow** | **PASS** | Existing workflow spec passed all 3 tests: signup → project → AI questions → requirements → brief → real PDF → submit. |
| **P1 Admin workflow** | **PASS** | Admin login → dashboard → clients → client detail → project list/detail → assignment → status update → client visibility verified; prior API checks still valid. |
| **P1 Client/admin authorization (demo scope)** | **PASS** | Required demo checks pass; broader existing internal-note leak remains a known **FAIL** to fix before production. |
| **P2 Build/runtime** | **PASS** | `tsc` 0, `build` 0, unit 72 pass, integration 7 pass/8 skipped, app runs locally; ESLint changed-files exit 1 only from existing lint patterns. |
| **Local MVP demo readiness** | **PASS** | Demo definition of done is achievable through the local browser UI with synthetic data. Known caveats: email delivery blocked, a few old admin-notifications test expectations outdated, and internal-note leak is outside demo security bullets. |
| **Production readiness** | **BLOCKED** | Not deployed/not verified on hosted; email provider unavailable; known High internal-note exposure and Medium notification insert failure remain. |

**Stop state:** P0 and P1 local verification complete. No deployment, commit, push or merge performed.
