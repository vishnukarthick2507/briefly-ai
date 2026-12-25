# E2E tests

## Default QA suite

`npx playwright test` runs `customer-admin.spec.ts` only. It starts the app on
`http://127.0.0.1:3100` with live AI calls disabled (`GEMINI_API_KEY=""`) and
uses the isolated local Supabase stack.

Customer journeys covered:

1. Public pages load and protected routes redirect to login.
2. Signup validation: required fields, email, phone, password rules, confirm
   password and terms checkbox.
3. Registration persists the auth user and client profile, login works, the
   session survives refresh, and logout blocks protected routes.
4. Duplicate email shows a safe error and creates no second profile.
5. Login validation and wrong-credential message.
6. Project creation, edit, persistence after reload, and deletion in the browser.
7. Workspace tabs show saved requirements, questions, risks, brief and activity
   after reload.
8. Login error and verification page load.

Admin journeys covered:

1. Admin login with a synthetic admin profile (`profiles.role = 'admin'`).
2. Admin dashboard statistics and authentication-protected API checks.
3. Navigation to Clients, Registered Users, Submissions, Projects, Developers,
   Notifications and Settings, plus client details and project details.
4. Logout revokes access to admin pages and admin APIs.
5. Non-admin accounts are rejected on `/admin/login` and redirected away from
   `/admin`; customer access to admin APIs returns 403.

Every test checks for unexpected browser console errors and page errors.
Expected 4xx responses from negative tests are listed explicitly.

Admin accounts are not hardcoded. The suite creates a temporary admin through
the local service role and deletes it after the run. In a deployed
environment, create the admin user through Supabase Auth and promote it with
`supabase/provision_first_admin.sql` or the `admin_set_user_role` RPC.

## Legacy specs (not part of this QA scope)

These files stay in the repository for history and are not selected by the
Playwright config:

| File | Why it is excluded |
| --- | --- |
| `acceptance.spec.ts` | Full client + admin acceptance audit with evidence output |
| `admin-notifications.spec.ts` | Admin email delivery notifications |
| `p0-regression.spec.ts` | Legacy admin and AI workflow regression suite |
| `workflow.spec.ts` | Full AI workflow; needs live AI calls |
| `deployed-validation.spec.ts` | Targets deployed environments, not local verification |
| `auth-oauth.spec.ts` | Expects the removed Google sign-in button |
