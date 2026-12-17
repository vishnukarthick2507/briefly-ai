# Six-Person Team Plan

## Rules
- One repository, one shared main branch, feature branches and pull requests.
- Agree types, API contracts, and DB schema before parallel coding.
- Do not rename endpoints, JSON fields, enums, or DB columns without coordinating.
- Merge small PRs continuously.
- Never commit credentials, .env.local, service-role keys, or real client data.

## Member 1 — Frontend / UX
Build landing/demo entry, project input, dashboard, analysis results, clarification questions, requirements and approval UI, brief view, and PDF download. Build against shared contracts. Include loading, empty, and error states.

## Member 2 — Backend / Orchestrator
Own Next.js Route Handlers, Zod request validation, Gemini wrapper, workflow orchestration, error handling, and integration. Coordinate contracts with Members 3–6.

## Member 3 — Agents 1–2
Build Requirement Analyzer and Requirement Classifier: prompts, typed outputs, Zod schemas, fixtures, and tests for evidence/assumption separation.

## Member 4 — Agents 3–4
Build Gap & Risk Agent and Question Generator: prompts, typed outputs, schemas, prioritization, examples, and tests.

## Member 5 — Database / Agent 5
Apply Supabase schema, implement data-access functions, build Answer Validation Agent, preserve answer history, and prevent silent overwrites of approved requirements.

## Member 6 — Agent 6 / PDF / QA
Build Brief Generation & Audit Agent, PDF export, end-to-end tests, demo script, and deployment support. Join integration from the first hours, not only at the end.

## First two hours
1. Confirm stack and repository branch workflow.
2. Member 2 + Member 5 align API and database behavior.
3. Members 3, 4, 6 agree agent input/output schemas with Member 2.
4. Member 1 builds UI against contract-shaped fixtures.
5. Add .env.example and confirm local app start.
6. Verify first API endpoint before parallel implementation.

## 48-hour timeline
### Day 1
- 0–2h: setup, shared types, contracts, DB connection.
- 2–6h: UI screens, API skeleton, agent schemas/prompts.
- 6–10h: Gemini service, agents, orchestrator, structured-output validation.
- 10–12h: first real flow: submit idea and render analysis.

### Day 2
- 12–16h: persistence for projects, requirements, questions, answers.
- 16–19h: answer validation, conflict handling, requirement approval.
- 19–21h: brief, audit, PDF.
- 21–24h: end-to-end tests, bug fixes, deployment, demo rehearsal.

## Integration gates
1. App starts and API route responds.
2. Project can be created and retrieved.
3. Idea triggers analysis and renders valid structured data.
4. Answer is saved and validated.
5. Brief is generated, audited, persisted, and exported.
6. Deployed demo passes the same scenario.

## Definition of done
Merged code, successful build, basic tests or verification notes, agreed contracts respected, and no breakage to the end-to-end journey. Under time pressure, cut extras before cutting the core flow.
## Authentication ownership (add before feature implementation)
- Member 2 owns the Supabase SSR integration, OAuth callback route, protected Route Handlers, and session verification.
- Member 5 owns the user_id migration, project ownership checks, RLS policies, and two-user isolation tests.
- Member 1 adds Google sign-in UI, loading/error states, sign-out UI, and protected navigation.
- Member 6 verifies OAuth redirect URLs on localhost and production, tests login/logout, checks unauthorized API responses, and runs cross-user access tests.
- All six teammates use their own GitHub accounts. The repository owner invites them as collaborators with Write access; only the owner should have Admin access.
- Use feature branches and pull requests. Do not share passwords, OAuth secrets, Supabase service-role keys, or personal access tokens.
- Only the designated project owner and required maintainers should have Supabase dashboard access. Share local secrets securely; each developer uses an ignored .env.local file.
- Configure production secrets in Vercel Environment Variables. Never commit .env.local or real credentials.

Authentication is a foundational gate: do not expose project creation, analysis, answer submission, brief generation, or PDF export until authentication and ownership checks are in place.