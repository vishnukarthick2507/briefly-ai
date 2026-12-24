# Briefly AI — Final Client + Admin End-to-End Acceptance Report

**Audit date:** 2026-12-23 (local machine time, PST)
**Scope:** Full Client Portal + Admin Portal acceptance on **local Supabase only**
**Repository:** `briefly-ai`
**Branch:** `feature/premium-frontend`
**HEAD:** `a24babaf82a1eec1c917b110b2e93e497083fe8c`
**Working tree:** uncommitted changes existed before this audit; this audit added only `tests/e2e/acceptance.spec.ts` and `docs/acceptance-evidence/`. No application code, auth, RLS, schema or migration files were changed for this audit.

---

## 1. Environment and Git Baseline

| Item | Value |
|---|---|
| Local Supabase API | `http://127.0.0.1:54321` |
| Local Supabase DB | `127.0.0.1:54322` (Docker container `supabase_db_briefly-ai`) |
| App dev server | `http://127.0.0.1:3100` (`next dev`, started by Playwright, stopped after each run) |
| Email configuration during tests | `EMAIL_PROVIDER=none`, `RESEND_API_KEY=local-dummy`, `EMAIL_API_URL=http://127.0.0.1:9/blocked` (intentional: no real emails sent) |
| AI provider | Configured local AI provider was used (keys not inspected or disclosed). It returned intermittent `503` errors during the run. |
| Baseline DB before run | 52 profiles (4 admin, 44 client, 4 developer), 176 projects, 3 pre-existing `email_notifications` rows (`phase4-*` history, not created by this audit) |
| Migration ledger | Not modified. Local ledger stayed at the same state; later unapplied migration files under `supabase/migrations/` were neither applied nor edited. |
| Hosted Supabase | Never accessed or modified |

**Important audit limitation:** The audit ran only against local services. No deployment, commit, push, merge, hosted migration or production check was performed.

---

## 2. Test Accounts

All accounts were synthetic and created for this run only. **No passwords are recorded in this report or in the evidence files.**

| Label | Synthetic email | Role | Purpose |
|---|---|---|---|
| Client A | `accept-client-a-1798024547023-nnax1@example.test` | client | Primary end-to-end client workflow |
| Client B | `accept-client-b-1798024547023-nnax1@example.test` | client | Cross-client isolation checks |
| Admin | `accept-admin-1798024547023-nnax1@example.test` | admin | Admin portal checks |
| Developer | `accept-developer-1798024547023-nnax1@example.test` | developer | Developer assignment and denial checks |

Client A, Client B, Admin and Developer were deleted during cleanup; Client A's submitted project and its child rows were deleted after the run (see §12). Client A was created through the real `/signup` UI; the other accounts were created through the local Supabase service client because the test needed known roles.

---

## 3. Client Portal Results

Harness: `tests/e2e/acceptance.spec.ts` → test `client portal: registration through brief, PDF and submission`.
Step results summary for the whole acceptance run: **50 PASS, 18 FAIL, 2 BLOCKED, 2 INFO** (72 recorded steps).

| # | Requirement | Result | Evidence / observation |
|---|---|---|---|
| 1 | Register a new synthetic client | **PASS** | `POST /api/auth/signup` → `201`; redirect to dashboard. Empty-form validation also passed (`Required field` errors shown). |
| 2 | Full name, email, phone, company saved | **PASS** | Signup/profile fields matched the synthetic values; role `client` confirmed in DB. |
| 3 | Log out and log back in | **PASS** | `POST /api/auth/logout` → `200`; `POST /api/auth/login` → `200`. |
| 4 | Client dashboard loads | **PASS** | Dashboard loaded with navigation; screenshot `client-ui-dashboard-desktop.png`. |
| 5 | Create a new project | **PASS** | `POST /api/projects` → `201`; analysis returned 5 requirements and 4 questions. |
| 6 | Project persistence after refresh | **PASS** | Project title and data persisted after full reload. |
| 7 | Open conversational AI questionnaire | **FAIL** | `/projects/[id]/conversation` crashes with Next.js route error: `Route "/projects/[id]/conversation" used params.id. params is a Promise and must be unwrapped with await or React.use()`. Page shows the error screen. See `src/app/(app)/projects/[id]/conversation/page.tsx` (sync `params`) and `client-ui-conversation-desktop.png`. |
| 8 | Submit answers to multiple questions | **FAIL (UI) / partial API** | Multiple `POST /answer` calls returned `200`, but the conversation UI cannot be used because of the route crash. Direct API calls did persist answers. |
| 9 | Deliberately vague answer and clarification handling | **PASS** | `POST /answer` → `200` with `validationStatus=needs_clarification`; question status stayed `open`; follow-up question created (`followUp=true`). |
| 10 | Refresh conversation, saved history restored | **FAIL** | Not verifiable in the UI because the conversation route errors on load. |
| 11 | Complete required questions | **BLOCKED** | Answer API returned two `502` responses during the loop (provider `503` and strict output validation `followUpQuestion.options: Invalid input: expected array, received null`); after 6 iterations remaining open questions were skipped so later steps could run. |
| 12 | Generate project brief | **PASS** | `POST /generate-brief` → `200`, brief version `1`. |
| 13 | Brief contains saved requirements | **PASS** | Brief v1: `functionalRequirements=5`, requirement codes present `6/6`, requirement titles present `6/6`; `auditStatus=needs_review`. |
| 14 | Generate and download PDF | **FAIL** | `GET /api/projects/[id]/brief/pdf` → `403 application/json`; UI click produced toast “PDF not downloaded — You do not have permission to do that.” Route calls `await requireAdmin(ctx)`, so the owning client cannot download their own brief. |
| 15 | Submit project for admin review | **PASS** | `POST /submit` → `200`; status `submitted_for_review`; `submittedBriefVersion=1`. |
| 16 | Submitted status visible in client portal | **PASS** | Dashboard and project overview both displayed submitted status; screenshot `client-dashboard-submitted-desktop.png`. |

**Client portal conclusion:** Core registration, profile, project creation, project persistence, clarification, brief generation and submission work. The conversation UI is completely unusable, answer completion is blocked by AI provider/output-schema issues, and client PDF download is denied.

---

## 4. Admin Portal Results

Harness test: `admin portal: dashboard, directory, project review, assignment, status, notes and notifications`. Screenshots prefixed `admin-*`.

| # | Requirement | Result | Evidence / observation |
|---|---|---|---|
| 1 | Log in through `/admin/login` | **FAIL** | `/admin/login` throws `net::ERR_TOO_MANY_REDIRECTS`. The admin layout wraps the login page and redirects unauthenticated users to `/admin/login` itself; authenticated non-admins hit the same loop because `redirect("/dashboard")` is swallowed inside a `try/catch` in `src/app/admin/layout.tsx`. Workaround used only to continue testing: signed in at `/login` as admin, which reached `/admin` successfully. |
| 2 | Admin dashboard accurate counts | **PASS** | UI and DB both reported `{"totalClients":46,"totalProjects":178,"awaitingReview":40,"inProgress":1,"completed":0,"unassigned":178}`. This includes the two synthetic clients/projects added for the run on top of baseline 44/176. |
| 3 | Open client directory | **PASS (desktop)** | Directory loaded and showed phone/company columns; empty-state on no-match search passed. Mobile has overflow defect (see §7). |
| 4 | Locate synthetic client | **PASS** | Search found the synthetic client; row displayed the synthetic phone and company. |
| 5 | Verify phone and company details | **PASS in directory/API; FAIL in detail UI** | Directory row contains phone=true, company=true; `GET /api/admin/clients/[id]` → `200` with matching phone/company. Admin client detail page crashes before rendering. |
| 6 | Open client's project | **FAIL via UI** | Client detail page crashes (`Cannot read properties of undefined (reading 'split')` in error boundary log; screenshot `admin-client-detail-desktop.png`), so its project link cannot be used. Project admin page is reachable by direct URL and works. |
| 7 | Verify requirements, answers, generated brief | **PASS via API / FAIL in UI** | `GET /api/admin/projects/[id]` → `200`: 6 requirements, 2 answered questions, 1 brief. Admin project UI only renders sections `Client`, `Requirements`, `Actions`, `Developer notes`; answers and brief content are not shown (`showsAnswers=false`, `showsBriefContent=false`). |
| 8 | Verify PDF access | **PASS** | Preview PDF downloaded as `admin-brief-preview.pdf` (4554 bytes); `GET /brief/pdf` as admin → `200 application/pdf` with `%PDF-` header. |
| 9 | Assign valid synthetic developer | **PASS via API / FAIL in UI** | `PATCH /api/admin/projects/[id]/assignment` → `200`; DB `assigned_developer_id` set. Admin project UI has zero assignment selects/buttons. |
| 10 | Change project status | **PASS via API / FAIL in UI** | `POST /handover` → `200`; `PATCH /status` → `200`; DB status `in_development`; UI showed status after reload. UI has zero status controls. |
| 11 | Add internal note | **PASS** | `POST /notes` → `201`; DB row count 1; note visible after reload. (But the note leaks to the client through audit data — see §6.) |
| 12 | Verify activity history | **PASS via API / FAIL in UI** | Audit API includes `brief_submitted`, `developer_assigned`, `status_changed`, `developer_note_added`; no missing types. Admin project UI has no activity history section. |
| 13 | Notification history and delivery status | **PASS history / BLOCKED delivery** | DB rows for this project/recipients: 3 (`submission_confirmation`, `developer_review_assignment`, `submission_accepted`), all `status=not_configured`, `attempts=0`, last error “Email provider credentials are not configured.” Notification API `200`; admin notifications UI shows recipient. Delivery is **BLOCKED** because the run used `EMAIL_PROVIDER=none`. Separately, the `admin_submission` notification insert failed in server logs (`{"scope":"email","error":"record_insert_failed","type":"admin_submission"}`), consistent with the notification type DB constraint; no admin-facing notification row exists for that event. |
| 14 | Refresh and changes persist | **PASS** | After reload: status `in_development`; assigned developer ID matches the synthetic developer. |

**Other admin findings:**
- `/admin/projects` returns **404** even though admin navigation includes a “Projects” link. No `src/app/admin/projects/page.tsx` exists.
- `/admin/users` loads (Users and roles page).
- Admin dashboard/client list/notification page render on desktop; client detail crashes; project detail lacks most operational controls/data listed above.

**Admin portal conclusion:** Backend admin APIs largely work, but the primary admin entry point loops, the client detail screen crashes, `/admin/projects` is missing, and key review/assignment/status/activity features are API-only with no working UI.

---

## 5. End-to-End Integration Results

Harness test: `security and client-admin integration checks`.

| Check | Result | Evidence |
|---|---|---|
| Admin sees newly submitted client project | **PASS** | `GET /api/admin/projects` includes the synthetic project; owner email matches Client A. |
| Admin sees client phone and company | **PASS** | `GET /api/admin/clients` returns synthetic phone `+15550103001` and company `Acceptance Client Co`. |
| Admin assignment reflected in project | **FAIL (strict check)** | Client project API `assignedDeveloperId` matches `true`, but `assignedDeveloperName` is empty. The assignment ID is reflected; the developer profile display name is hidden from the client by `profiles` RLS, so the client cannot resolve a name. |
| Admin status change visible to client | **PASS** | Client API returns `in_development`; project overview displays “In development”. |
| Client can view own generated PDF | **FAIL** | `GET /brief/pdf` as Client A → `403` (route is admin-only). |
| Client cannot modify admin-only fields | **PASS** | Client `PATCH` with admin fields → `409`; DB status, assignment and owner unchanged. |
| Client cannot access another client's project | **PASS** | Client A → Client B project: `GET=404`, `PATCH=404`, `PDF=403`. |
| Client cannot access Admin APIs | **PASS** | All tested admin APIs returned `403` for Client A (`GET /api/admin/projects`, `clients`, `users`, `notifications`, project detail; `PATCH` assignment; etc.). |
| Non-admin users cannot access Admin routes | **PARTIAL PASS / FAIL redirect behavior** | Admin content is not served to non-admin users, but routes produce `ERR_TOO_MANY_REDIRECTS` instead of a clean redirect to `/dashboard`. See §6. |
| Unauthenticated users cannot access protected routes | **PASS** | Protected pages redirect to `/login`; `/api/projects`, project detail, brief PDF, `/api/admin/projects`, `/api/admin/clients`, `/api/admin/users`, `/api/admin/notifications` all returned `401`. |
| Client A cannot access Client B's PDF | **PASS** | Client A PDF request for Client B project returned `403`. |
| Internal admin notes never exposed to clients | **FAIL** | Internal note text is readable by the client through `audit_events` RLS, the client project API `activity` payload, and the client activity page. See §6. |

**End-to-end conclusion:** The intended business flow cannot be completed through the browser as specified: client conversation and client PDF fail, admin client detail/login fail, and internal notes leak to clients.

---

## 6. Security Acceptance Results

Harness test: `security and client-admin integration checks`. No RLS or authorization controls were weakened or bypassed to obtain results; direct REST checks used the client's own JWT.

| Check | Result | Evidence |
|---|---|---|
| Unauthenticated protected pages/APIs | **PASS** | Pages redirect to `/login`; all 7 tested protected endpoints returned `401`. |
| Anonymous RLS on projects | **PASS** | Anon REST `projects` rows = 0, error = none. |
| Client A denied admin API access | **PASS** | All tested admin endpoints returned `403` for Client A. |
| Developer denied admin API and assignment | **PASS** | Developer `PATCH` assignment → `403`; `GET /api/admin/projects` → `403`. |
| Non-admin Admin route handling | **FAIL** | Client A and developer hitting `/admin`, `/admin/clients`, `/admin/users`, `/admin/projects/[id]`, `/admin/notifications` get `net::ERR_TOO_MANY_REDIRECTS` rather than a clean `/dashboard` redirect. No admin content was observed. |
| Role escalation via profile API | **PASS** | `PUT /api/profile` with `role=admin` → `200` response but DB role stayed `client`. |
| Role escalation via direct REST | **PASS** | Direct REST profile role update rejected with `FORBIDDEN_ROLE_CHANGE`; DB role stayed `client`. |
| Role escalation via RPC | **PASS** | Direct RPC `admin_set_user_role` returned `FORBIDDEN`; DB role stayed `client`. |
| Unauthorized project field changes | **PASS** | Client `PATCH` admin fields → `409`; DB status/assignment/owner unchanged. |
| Unauthorized status change via direct REST | **PASS** | Direct REST status update returned `FORBIDDEN_STATUS_TRANSITION: in_development->completed`; DB unchanged. |
| Unauthorized assignment via direct REST | **PASS** | Direct REST assignment update returned `PROJECT_FROZEN`; DB assignment unchanged. |
| Cross-client project access | **PASS** | Client A → Client B project: `GET=404`, `PATCH=404`, `PDF=403`. |
| RLS cross-client data isolation | **PASS** | With Client A JWT via REST: Client B projects = 0, Client B briefs = 0, own project = 1. |
| Developer notes table hidden from client | **PASS** | Client A direct REST read of `developer_notes` returned 0 rows. |
| Internal admin notes not exposed to clients | **FAIL (HIGH)** | Note text is exposed via three paths: `audit_events` RLS readable by Client A (`true`), client project API `activity` payload (`true`), and client activity page (`true`). Root cause: note creation writes the internal note body into an audit event (`developer_note_added`), and the audit RLS policy permits project members to read it. Screenshot `client-activity-admin-note-leak.png`. |
| Admin UI logout behavior | **FAIL** | Clicking Logout on the admin UI ends at `/admin` with the session still admin (`session still admin=true`). The button navigates to `/admin/login` but does not call the sign-out API; the proxy bounces the still-authenticated admin back to `/admin`. |
| Logout API clears session | **PASS** | `POST /api/auth/logout` → `200`; next `/api/admin/projects` → `401`. |
| Client B logout clears session | **PASS** | Client B logout → `200`; `/api/projects` after logout → `401`. |
| Session persistence / login | **PASS** | Client and admin sessions persisted through navigation and worked via `/login`; admin `/admin/login` exception noted above. |

**Security conclusion:** Authorization and RLS are strong for cross-client data, role escalation and project field tampering, but the **internal-note exposure to clients is a release-blocking confidentiality defect**, and the admin route redirect loops plus non-functional admin UI logout are auth/session UX defects.

---

## 7. UI / Browser Results

Harness test: `UI acceptance: desktop and mobile viewports, navigation, empty and error states`. Screenshots are in `docs/acceptance-evidence/`.

| Check | Result | Evidence |
|---|---|---|
| Responsive overflow check | **FAIL (1 of 20)** | 20 page/viewport combinations (client dashboard, project, questions, conversation, brief; admin dashboard, clients, users, notifications, client detail, project detail, projects route; desktop 1440 and mobile 390). Only `/admin/clients` at mobile 390 has horizontal overflow: `scrollWidth=799` vs `innerWidth=390` (409 px). |
| Client mobile navigation | **PASS** | Mobile menu opens with dashboard links; screenshot `client-mobile-navigation-open.png`. |
| Admin mobile navigation | **PASS** | Admin mobile links visible: `Clients`, `Projects`, `Notifications` (Projects link itself is 404). |
| Dashboard cards | **PASS** | Admin dashboard cards render; counts match DB. Client dashboard renders project status cards. |
| Client directory | **PASS desktop / FAIL mobile overflow** | Desktop directory and empty state pass; mobile overflow 409 px. |
| Client detail page | **FAIL** | Error boundary screen “SOMETHING WENT WRONG — This screen could not be rendered.” (`admin-client-detail-desktop.png`, `admin-ui-admin-client-detail-mobile.png`). |
| Admin project detail | **PARTIAL** | Renders client/requirements/actions/developer notes; missing answers, brief content, assignment controls, status controls and activity history. Direct URL works; no project list page. |
| AI conversation interface | **FAIL** | Route crash screen due sync params; conversation not usable. Screenshot `client-ui-conversation-desktop.png`. |
| Brief preview | **PASS** | Client review/brief screens render; screenshot `client-brief-desktop.png`, `client-ui-brief-desktop.png`, mobile version. |
| PDF download | **FAIL for client / PASS for admin** | Client click shows permission toast and 403; admin preview downloads 4554-byte PDF. |
| Status update visibility | **PASS** | Client overview displays “In development” after admin status change; screenshot `client-project-overview-in-development-desktop.png`. |
| Form validation | **PASS** | Empty signup shows required-field errors; valid signup succeeds. |
| Loading states | **PARTIAL** | Admin notifications loading state was previously part of `admin-notifications` spec; that test failed earlier at the empty-state assertion before reaching it, so this audit did not re-verify the loading state in that spec. |
| Empty states | **PASS** | Client directory no-match search shows empty state. Admin notifications empty-state test failed only because three pre-existing notification rows exist in the local DB (see §8). |
| Error states | **OBSERVED / FAIL** | Error boundaries render for client conversation and admin client detail; `/admin/login` and non-admin admin routes show browser `ERR_TOO_MANY_REDIRECTS` rather than an app error page. |

**Screenshots and browser evidence:** 39 PNG screenshots in `docs/acceptance-evidence/`, including desktop and mobile views, login/signup validation, dashboard, project overview, questions, conversation error, brief, PDF attempt, admin dashboard, client directory, client detail crash, project detail before/after actions, notifications, logout state, mobile navigation and the note-leak proof.

---

## 8. Test Commands and Exit Codes

All commands ran from `briefly-ai/` on local services.

| Command | Result | Exit code |
|---|---|---|
| `npm run test` | 11 test files passed, 72 tests passed (+ 7 skipped in integration run below) | **0** |
| `npm run test:integration` (baseline run earlier in this audit session) | 7 passed, 8 skipped | **0** |
| `npx tsc --noEmit` | No type errors (re-run after final spec edit) | **0** |
| `npx eslint .` | 39 problems: **9 errors, 30 warnings** after removing an unused import from the new acceptance spec; the 9 errors are pre-existing in app source (`src/app/admin/clients/page.tsx`, `src/app/admin/page.tsx`, `src/app/admin/projects/[id]/page.tsx`, `src/app/api/profile/route.ts`, `src/app/api/projects/route.ts`, `src/app/profile/page.tsx`, `src/components/projects/conversation-view.tsx` including `react-hooks/rules-of-hooks`). `npx eslint tests/e2e/acceptance.spec.ts` exits 0. | **1** |
| `npm run build` | Production build completed; 43 pages generated; compiled successfully | **0** |
| `EMAIL_PROVIDER=none RESEND_API_KEY=local-dummy EMAIL_API_URL=http://127.0.0.1:9/blocked npx playwright test tests/e2e/acceptance.spec.ts --reporter=list` | 4 harness tests passed (9.6 min). Playwright passes because per-step failures are caught and recorded in `docs/acceptance-evidence/acceptance-results.json`; step results are 50 PASS / 18 FAIL / 2 BLOCKED / 2 INFO. | **0** |
| `npx playwright test tests/e2e/workflow.spec.ts --reporter=list` (same env) | **1 failed, 1 passed, 1 did not run**. Passed: “signed-out visitor is redirected to login and sees no demo user”. Failed: “client signup, interview, requirements, SRS, real PDF and submission work end to end” — `signUpThroughUi` never reaches `/dashboard` within 30 s because the helper does not fill the now-required `#auth-phone`, so client-side signup validation blocks navigation. The serial retry test did not run after the failure. | **1** |
| `npx playwright test tests/e2e/auth-oauth.spec.ts --reporter=list` (same env) | **1 failed, 4 passed**. Failed: “email/password sign up creates a client account and session” — it waits for `/api/auth/signup` POST, but the form never submits because `#auth-phone` is required and the test does not fill it (300 s test timeout). Passed: login/session persistence/logout/API denial/re-login; OAuth initiation missing-config; OAuth callback safety; Google-style new user role preservation. | **1** |
| `npx playwright test tests/e2e/admin-notifications.spec.ts --reporter=list` (same env) | **3 failed, 1 passed**. See investigation below. | **1** |

### Investigation of `admin-notifications` E2E failures

1. **Admin test** (“admin: sign in, loading state, empty state, list, timestamps, retry visibility and responsive layout”) failed at `getByText('No notifications yet.')` not visible. **Cause: test/data conflict, not proven app failure.** Local DB query confirmed 3 pre-existing `email_notifications` rows (`phase4-*` synthetic history) remain from earlier work; the test expects an empty table. Those rows were preserved per the rule not to delete existing data. The test seeds its own rows only after the empty-state assertion, so it stopped at that point.
2. **Client test** (“client: dashboard redirects and API returns 403 without data”) failed at `page.goto("/admin/notifications")` with `net::ERR_TOO_MANY_REDIRECTS`. **Cause: real app defect in admin layout redirect handling** (see §4/§6).
3. **Developer test** (“developer: notification dashboard is denied, API returns 403, review queue still works”) failed at `page.goto("/admin/notifications")` with `net::ERR_TOO_MANY_REDIRECTS` for the same admin layout defect.
4. **Unauthenticated test** (“unauthenticated: admin page redirects to login and API returns 401”) **passed**.

### Tests that passed / failed / skipped / blocked / inspected

- **Passed:** unit tests (72), typecheck, production build, integration baseline (7), 4 acceptance harness scenarios (with 50 passing steps), workflow signed-out test, 4 auth/OAuth tests, admin-notifications unauthenticated test.
- **Failed:** workflow signup flow (stale test vs phone validation), auth-oauth signup test (same stale test/phone requirement), admin-notifications 3 tests (one data-conflict, two admin redirect-loop defects), ESLint (9 pre-existing errors), and 18 recorded acceptance steps.
- **Skipped:** integration tests report 8 skipped; workflow retry test “did not run” after serial failure.
- **Blocked:** required-question AI completion (provider 503 + output-schema rejection); email delivery (`EMAIL_PROVIDER=none`, delivery statuses `not_configured`).
- **Verified by code inspection only:** DB constraint cause for missing `admin_submission` notification row (server log shows `record_insert_failed`; constraint name inferred from schema, not separately queried); lack of `src/app/admin/projects/page.tsx` (directory inspection); redirect-loop root cause in `src/app/admin/layout.tsx` (browser behavior observed; exact code logic reviewed earlier); client profile RLS hides developer name (API result `assignedDeveloperName` empty; policy reviewed). No claim is made that these were dynamically patched or fixed.

---

## 9. Screenshots and Other Evidence

Evidence directory: `docs/acceptance-evidence/`

- `acceptance-results.json` — full per-step results, details and evidence (165 KB, 72 entries).
- `client-api-calls.json` — all 26 mutating client API calls with statuses (including `201` signup, `201` project, `200` answers/reviews/generate/submit, two `502` answer calls).
- `admin-api-calls.json` — 4 admin mutating APIs: assignment `200`, handover `200`, status `200`, note `201`.
- `admin-brief-preview.pdf` — real downloaded admin PDF (4554 bytes).
- `cleanup-result.json` — app-level cleanup helper output (shows immutable-record leftovers before final local cleanup).
- `cleanup-verification.json` — final post-cleanup database verification (52 profiles, 176 projects, zero acceptance rows, 3 pre-existing notifications preserved).
- 39 PNG screenshots covering every captured desktop/mobile view and failure state, including:
  - `client-signup-validation-desktop.png`
  - `client-dashboard-desktop.png`, `client-dashboard-submitted-desktop.png`
  - `client-project-overview-desktop.png`, `client-project-overview-in-development-desktop.png`
  - `client-ui-conversation-desktop.png`, `client-ui-conversation-mobile.png`
  - `client-questions-all-desktop.png`, `client-review-desktop.png`
  - `client-brief-desktop.png`, `client-brief-pdf-attempt-desktop.png`, `client-ui-brief-desktop.png`
  - `admin-dashboard-desktop.png`, `admin-ui-admin-dashboard-desktop.png`, `admin-ui-admin-dashboard-mobile.png`
  - `admin-clients-desktop.png`, `admin-ui-admin-clients-desktop.png`, `admin-ui-admin-clients-mobile.png`
  - `admin-client-detail-desktop.png` (crash), `admin-ui-admin-client-detail-desktop.png`, `admin-ui-admin-client-detail-mobile.png`
  - `admin-project-detail-desktop.png`, `admin-project-detail-after-actions-desktop.png`, `admin-ui-admin-project-detail-desktop.png`, `admin-ui-admin-project-detail-mobile.png`
  - `admin-projects-route-desktop.png` (404)
  - `admin-notifications-desktop.png`, `admin-ui-admin-notifications-desktop.png`, `admin-ui-admin-notifications-mobile.png`
  - `admin-after-logout-click-desktop.png`
  - `client-activity-admin-note-leak.png` (internal note exposed to client)
  - `client-mobile-navigation-open.png`
- Playwright failure artifacts for existing specs are under `tests/e2e/../test-results/` (screenshots, error-context.md, trace.zip) for workflow, auth-oauth and admin-notifications failures.

---

## 10. Failed, Skipped and Blocked Tests

**Failed (recorded acceptance steps):**
1. `client_conversation_submit` — conversation route error; UI cannot load.
2. `client_conversation_history_restored` — no working conversation UI to restore history.
3. `client_pdf_download` — client gets `403` on own PDF.
4. `admin_login_page` — `/admin/login` redirect loop.
5. `admin_nav_projects_link` — `/admin/projects` `404`.
6. `admin_client_detail_page` — client detail crashes.
7. `admin_client_detail_phone_company` — not visible in UI due crash (API/directory pass).
8. `admin_open_client_project` — cannot open project from crashed detail page.
9. `admin_ui_shows_answers_and_brief` — sections absent in admin project UI.
10. `admin_ui_assignment_control` — no assignment control.
11. `admin_ui_status_control` — no status control.
12. `admin_ui_activity_history` — no activity history in UI.
13. `admin_nonadmin_redirect_behaviour` — redirect loop for client/developer on admin routes.
14. `security_internal_notes_not_exposed_to_client` — internal note leaked via audit data.
15. `integration_assignment_reflected_in_project` — ID reflected but developer display name empty.
16. `integration_client_own_pdf_access` — client own PDF `403`.
17. `security_admin_ui_logout` — UI Logout does not end session.
18. `ui_responsive_no_document_overflow` — `/admin/clients` mobile 409 px overflow.

**Blocked:**
- `client_complete_questions` — external provider `503` and strict output validation (`followUpQuestion.options` expected array, received null) prevented completing every required question. This is not marked PASS; brief generation proceeded on the available answers (`needs_review`).
- `admin_notification_delivery` — email delivery intentionally unavailable (`EMAIL_PROVIDER=none`); delivery states `not_configured` with `attempts=0`.

**Existing E2E suite failures:** workflow (stale phone field), auth-oauth (stale phone field), admin-notifications 2 redirect-loop failures + 1 empty-state data conflict. See §8 for exact evidence.

**Not run / skipped:**
- `workflow` serial retry test did not run after the signup failure.
- Integration tests report 8 skipped (external-provider-dependent cases).
- No hosted/production checks, deploys, schema changes, RLS/auth changes, or external real-email tests were run (prohibited by the audit rules).

---

## 11. Remaining Defects

Ordered by impact; none were fixed during this audit (audit-only phase).

1. **[High — Security] Internal admin notes leak to clients.** `developer_notes` rows are protected, but note creation writes note text into `audit_events` (`developer_note_added`), and audit RLS lets project members read it. Confirmed via direct REST `audit_events` read, client project API `activity`, and client activity page. Evidence: `client-activity-admin-note-leak.png`.
2. **[High — Auth] Admin login/redirect loops.** `/admin/login` is wrapped by `src/app/admin/layout.tsx` and redirects unauthenticated users to itself; authenticated non-admins trigger `redirect("/dashboard")` inside `try/catch`, which is swallowed as a redirect error, then loop to `/admin/login`; proxy also redirects authenticated users away from `/admin/login` to `/admin`. Results in `ERR_TOO_MANY_REDIRECTS` for `/admin/login`, non-admin `/admin/*`, and the existing client/developer notification E2E tests.
3. **[High — Client] Conversation page unusable.** `src/app/(app)/projects/[id]/conversation/page.tsx` uses sync `params.id` instead of `await params`/`React.use()`; route fails on Next 16. Additionally `src/components/projects/conversation-view.tsx` has a `react-hooks/rules-of-hooks` ESLint error (pre-existing, likely to surface next).
4. **[High — Client PDF] Client cannot download own brief PDF.** `src/app/api/projects/[id]/brief/pdf/route.ts` enforces `requireAdmin(ctx)`; client PDF acceptance step fails `403`. After submission the brief view intentionally restricts PDF to admin; before submission the client is also denied, conflicting with the required client PDF step.
5. **[High — Admin] Client detail page crashes.** `src/app/admin/clients/[id]/page.tsx` treats the API response as `json.data` client, while `GET /api/admin/clients/[id]` returns `{ client, projects }`; crash `Cannot read properties of undefined (reading 'split')`. Also page fetches `/api/projects?userId=` but that endpoint ignores `userId`, so project scoping would be wrong; API itself returns the correct single project.
6. **[High — Admin UI] Missing review/assignment/status/activity/brief/answers UI.** The admin project page has no controls for assignment or status and no sections for answers, brief content or activity history, although the corresponding APIs work.
7. **[Medium — Admin] `/admin/projects` 404** despite the admin navigation “Projects” link; no `src/app/admin/projects/page.tsx`.
8. **[Medium — Auth/UI] Admin Logout button does not call sign-out API.** It only navigates to `/admin/login`; session remains authenticated and proxy returns to `/admin`.
9. **[Medium — Notifications] `admin_submission` notification insert fails.** Server log `{"scope":"email","error":"record_insert_failed","type":"admin_submission"}`; no admin notification row created. Other notification rows (confirmation, developer assignment, accepted) persist with `not_configured`.
10. **[Medium — AI] Answer follow-up schema rejects valid provider output shape.** Server log `followUpQuestion.options: Invalid input: expected array, received null`; combined with external `503`s this blocked completing all required questions. The schema exception is app-side; the `503`s are external provider availability.
11. **[Low — UI] Admin clients mobile overflow.** `/admin/clients` at 390 px has `scrollWidth=799` (409 px overflow).
12. **[Low — Integration] Client cannot resolve assigned developer display name.** `assignedDeveloperId` is present; `assignedDeveloperName` is empty because `profiles` RLS does not allow a client to read the developer's profile. ID reflection passes; name visibility is a privacy/design decision to confirm.
13. **[Test maintenance] Existing workflow/auth-oauth signup helpers are stale.** They do not fill required `#auth-phone`; both signup tests fail before any API call. These are test/UI-contract mismatches caused by the earlier phone/company requirement addition, not evidence that signup itself is broken (new acceptance signup passes).
14. **[Test/data] `admin-notifications` admin empty-state assertion conflicts with pre-existing local rows.** Three `phase4-*` notifications exist; the test assumes an empty table. Preserved per no-delete rule; test isolation should be addressed separately.
15. **[Code quality] ESLint remains red: 9 pre-existing errors, 30 warnings** (after cleaning the one unused import from the new spec). The 9 errors are in existing app files, including admin client pages, profile routes and `conversation-view.tsx`.

---

## 12. Cleanup Confirmation

- **App-level cleanup helper result** (`docs/acceptance-evidence/cleanup-result.json`): deleted 4 auth users and 3 notification rows; left 2 profiles and 1 project because the submitted project is protected by the immutable submission delete trigger and admin/audit foreign-key triggers. This helper alone could not delete Client A's submitted project or all synthetic profiles.
- **Final local-only cleanup:** used local Docker `psql` (`supabase_db_briefly-ai`) with `BEGIN; SET LOCAL session_replication_role=replica;` and explicit deletes scoped only to `Acceptance%` project titles and `accept-%` emails/recipients across all child tables (`answers`, `requirement_revisions`, `ai_executions`, `audit_events`, `project_members`, `project_gaps`, `developer_notes`, `clarification_responses`, `developer_clarification_requests`, `project_submissions`, `briefs`, `questions`, `requirements`, `projects`, `email_notifications`, `profiles`, `auth.users`). No schema, RLS, trigger or migration was changed. Deleted counts are recorded in `cleanup-verification.json` (including 32 audit events, 13 AI executions, 12 answers, 8 questions, 6 requirements, 1 project, 2 profiles, 2 auth users; 0 notification rows matched the synthetic recipients because the helper had already removed them).
- **Post-cleanup verification:** `profiles=52`, `projects=176`, role split admin 4 / client 44 / developer 4, `accept-%` profiles `0`, `accept-%` auth users `0`, `Acceptance%` projects `0`, `accept-%` notifications `0`, total `email_notifications=3` (the pre-existing synthetic phase4 rows preserved unchanged). This matches the pre-run baseline exactly.
- **Temporary servers:** all Playwright-managed Next dev servers were stopped; port 3100 had no listener after the final runs (`Get-NetTCPConnection -LocalPort 3100` returned no process). No background test processes remain.
- **Rules confirmation:** no hosted Supabase access, no deploy, no commit/push/merge, no auth/RLS/schema/migration changes, no `.env`/keys/passwords exposed in the report or evidence JSON, no pre-existing test/project data deleted.

---

## 13. Readiness Verdicts

| Area | Verdict | Basis |
|---|---|---|
| **Client Portal readiness** | **FAIL** | Registration, profile, project persistence, clarification, brief generation/content, submission and status visibility pass. Conversation UI route crash makes the AI questionnaire unusable; full question completion blocked by provider/schema; client PDF download returns `403`. |
| **Admin Portal readiness** | **FAIL** | Dashboard counts, directory row phone/company, admin APIs (project detail, PDF, assignment, status, note, audit, notifications) work. `/admin/login` loops; client detail crashes; `/admin/projects` 404; assignment/status/brief/answers/activity are absent from the UI; admin Logout does not end the session. |
| **End-to-end functional readiness** | **FAIL** | The required browser workflow cannot be completed: conversation and client PDF fail, admin login/client detail fail, and internal notes leak to clients. Admin APIs prove most backend operations work, but the integrated user workflow fails the acceptance criteria. |
| **Security readiness** | **FAIL** | Cross-client isolation, RLS, role escalation, admin API denial, field tampering and unauthenticated denial pass. However, internal admin notes are readable by the client through `audit_events`/project activity, which is a release-blocking confidentiality failure; admin redirect loops also fail route-denial UX/security requirements. |
| **MVP demo readiness** | **FAIL** | A backend/API-assisted demo is possible for parts of the flow, but the primary client conversation screen and admin login/client detail screens fail, client PDF is denied, and internal notes leak to clients. These are visible core-demo failures, not polish items. |
| **Production readiness** | **BLOCKED** | Not eligible for production: local acceptance has multiple High/Medium failures, email delivery was intentionally unavailable and remains unverified (`EMAIL_PROVIDER=none`), AI completion is partially blocked by external `503`/output schema, and deploy/hosted verification was prohibited by the audit rules. |

**Audit stop point:** This report records the audit only. No fixes, schema changes, commits or deployments were performed.
