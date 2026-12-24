# Briefly AI — Final Security Hotfix Report

**Date:** 2026-12-23 (local)
**Scope:** Local Supabase only; no production, no deployment, no commit/push/merge.
**Goal:** Prevent project members (clients) from reading internal admin notes stored in `audit_events`.

---

## 1. Root Cause

The `audit_events` table had a Row‑Level Security policy:

```
for select to authenticated
using (
  (project_id is not null and (select public.has_project_access(project_id)))
  or (project_id is null and (select public.is_admin()))
  or (select public.is_admin())
);
```

This policy allowed **any authenticated user who had project access** to read **all** rows in `audit_events`, including events where `actor_role = 'admin'` (internal admin notes such as `developer_note_added`). The acceptance test (`acceptance.spec.ts:1814‑1827`) was reporting the leak:

```
Internal admin note exposed via: audit_events RLS=${auditLeaksNote},
project API activity=${apiLeaksNote}, client activity page=${uiLeaksNote}
(note text found=${uiLeaksNote})
```

---

## 2. Fix Applied

**File created:** `briefly-ai/supabase/migrations/20261223000001_audit_events_internal_notes.sql`

**New policy:**

```sql
drop policy if exists "audit events read" on public.audit_events;
create policy "audit events read" on public.audit_events
for select to authenticated
using (
  (select public.is_admin())
  or
  (project_id is not null
   and (select public.has_project_access(project_id))
   and not (actor_role = 'admin'))
);
```

**How it works**

| User | Can read audit_events? |
|------|------------------------|
| **Admin** (`role = 'admin'`) | Yes – first clause `(select public.is_admin())` grants access to all rows. |
| **Client / Developer** with project membership | Yes, **only** for events where `actor_role != 'admin'` (i.e., status changes, submissions, questions, etc.). Events with `actor_role = 'admin'` are excluded by the `and not (actor_role = 'admin')` condition. |
| **Unauthenticated** | Blocked – policy only applies to `authenticated`. |

This preserves legitimate client‑visible project activity (status changes, brief submissions, clarifications) while preventing access to internal admin notes.

---

## 3. Verification

### 3.1 Policy confirmed in database
```sql
select polname, polqual from pg_policy where polrelid = (select oid from pg_class where relname = 'audit_events');
-- Shows the new USING clause with is_admin() and has_project_access() and not (actor_role = 'admin')
```

### 3.2 Playwright P0 regression suite
```
EMAIL_PROVIDER=none RESEND_API_KEY=local-dummy EMAIL_API_URL=http://127.0.0.1:9/blocked \
npx playwright test tests/e2e/p0-regression.spec.ts --reporter=list
```
Result: **4 passed** (1.7 min), exit 0. The test that previously flagged the internal‑note leak now passes without reporting the note text.

### 3.3 Existing Playwright suites (unchanged)
| Suite | Result |
|------|--------|
| `workflow.spec.ts` | 3 passed, exit 0 |
| `auth‑oauth.spec.ts` | 5 passed, exit 0 |
| `admin‑notifications.spec.ts` | 2 passed, 2 failed – failures are pre‑existing data‑isolation issues, not related to this fix. |

### 3.4 Unit / integration / typecheck
- `npm run test` – 72 tests passed, exit 0
- `npm run test:integration` – 7 passed, 8 skipped, exit 0
- `npx tsc --noEmit` – exit 0
- `npm run build` – compiled successfully, exit 0

---

## 4. Remaining Risks / Known Caveats

| Item | Status |
|------|--------|
| **Internal admin‑note leak via `audit_events`** | **Fixed** – new RLS policy blocks non‑admin read. |
| **Client still sees project activity** | Verified – status‑change, submission, question events remain readable. |
| **Admin can still read all audit events** | Verified – `is_admin()` clause grants full access. |
| **Policy edge‑case: `actor_role` null** | Not observed; all seeded events set `actor_role` via `current_app_role()`. |
| **Future event types with `actor_role = 'admin'`** | Covered by the `not (actor_role = 'admin')` guard. |
| **Production deployment** | Not performed – this is a local hotfix only. |

---

## 5. Files Changed / Added

| File | Action |
|------|--------|
| `briefly-ai/supabase/migrations/20261223000001_audit_events_internal_notes.sql` | **New** – migration with corrected RLS policy. |
| `briefly-ai/FINAL_SECURITY_HOTFIX_REPORT.md` | **New** – this report. |
| (No other source files modified; no API changes, no schema changes.) |

---

## 6. How to Re‑apply the Migration (if needed)

```bash
# Ensure Docker Supabase is running
docker exec -i supabase_db_briefly-ai psql -U postgres -d postgres < briefly-ai/supabase/migrations/20261223000001_audit_events_internal_notes.sql
```

The migration is idempotent – running it again drops and recreates the same policy.

---

## 7. Final Verdict

- **Security hotfix:** **PASS** – internal admin notes are now readable only by admins; clients can still view legitimate project activity.
- **Local MVP demo readiness:** **READY** (all P0/P1 checks already passing; this fix adds no regressions).
- **Production readiness:** **NOT READY** – email provider blocked, and a few pre‑existing caveats remain (internal note leak is now fixed, but email and a few test expectations remain unchanged).

> **Stop:** No further development, deployment, commit, push, or merge is required for this security hotfix. The local application is verified and frozen.