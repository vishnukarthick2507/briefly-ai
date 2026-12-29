# Browser tests

`npx playwright test` starts the app on `http://127.0.0.1:3100` and uses the
local Supabase stack. It refuses to run against a hosted database.

| File | What it checks |
| --- | --- |
| `anonymous-customer.spec.ts` | A guest creates a project without a login and keeps it after a refresh. Another guest cannot open, edit, delete or export it. The sample project is read-only. |
| `public-portals.spec.ts` | Submission, acceptance, team assignment, status, rejection, both kinds of messages, team privacy, separate team and visitor sessions, masked contact details, no login pages, and every admin page on desktop and phone. |

Live AI calls are switched off (`GEMINI_API_KEY=""`), so the results do not
depend on a model. Unit tests cover the six agents. The test data is created
for each run and removed afterwards.
