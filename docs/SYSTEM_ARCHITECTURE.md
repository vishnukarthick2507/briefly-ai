# System Architecture

## Architecture decision
Use one Next.js full-stack application for the two-day MVP. Next.js App Router provides the UI and Route Handlers, avoiding a separate Express server, separate CORS configuration, and multiple deployments.

## Stack
- Next.js 16 App Router + TypeScript
- Gemini API through one server-only wrapper
- Supabase PostgreSQL
- Zod validation
- Tailwind CSS
- PDFKit
- GitHub and Vercel (subject to account configuration)

Verify the current Gemini model identifier, quota, pricing, and data terms during setup. Do not assume unlimited free access.

## Request flow
Browser → Next.js Route Handler → Zod validation → application service/orchestrator → agent modules → shared Gemini service → validated result → server-side Supabase persistence → response to browser. PDF route loads a saved brief and generates a PDF server-side.

## Suggested layout
```text
src/
  app/
    page.tsx
    dashboard/page.tsx
    projects/[id]/page.tsx
    projects/[id]/analysis/page.tsx
    projects/[id]/questions/page.tsx
    projects/[id]/brief/page.tsx
    api/projects/route.ts
    api/projects/[id]/route.ts
    api/projects/[id]/analyze/route.ts
    api/projects/[id]/answer/route.ts
    api/projects/[id]/generate-brief/route.ts
    api/projects/[id]/brief/pdf/route.ts
  agents/orchestrator.ts
  agents/analyzer.agent.ts
  agents/classifier.agent.ts
  agents/gap-risk.agent.ts
  agents/question-generator.agent.ts
  agents/validator.agent.ts
  agents/brief-auditor.agent.ts
  components/
  lib/ai/gemini.ts
  lib/supabase/server.ts
  lib/validation/
  lib/pdf/
  services/
  types/
supabase/schema.sql
docs/
```
Keep the implementation lean; do not create unused folders simply to match this diagram.

## Agent execution
Initial analysis: Analyzer + Classifier, then Gap/Risk + Question Generator. Adjacent stages can be grouped into two structured-output calls. Answer submission: save original answer, run Validator, persist validation and proposed updates. Brief: generate structured brief, audit it, validate and persist a new version, then export PDF.

## Security boundaries
- Gemini calls only from server code.
- Supabase service-role key only on the server.
- Never expose secrets through NEXT_PUBLIC variables.
- Browser calls application APIs; it does not call Gemini directly.
- Model cannot issue SQL or unrestricted database writes.
- Validate model output with Zod and backend business rules before saving.
- Verify project access on every operation.

## Failure handling
Return clear validation, not-found, conflict, provider, and rate-limit errors. Use bounded retries for transient provider failures. Never fabricate AI output on failure; return an actionable error and allow retry. Log sanitized metadata, not secrets or unnecessary client content.

## Environment
Use .env.example placeholders and local .env.local files. Keep real credentials out of Git.
## Authentication and authorization
Use Supabase Auth with Google OAuth as the primary sign-in and email/password as a fallback. Use @supabase/ssr for Next.js server/browser clients and an /auth/callback Route Handler to exchange the OAuth code for a cookie-backed session.

Every protected page and Route Handler must verify the session. For project-scoped operations, verify project.user_id matches the authenticated user. Enable PostgreSQL RLS on projects and all child tables; child-table policies must check ownership through the parent project. Use session-scoped Supabase clients for normal user requests. The service-role key bypasses RLS and must not be used as a shortcut for ordinary requests.

Google OAuth has two separate redirect settings: Google's authorized redirect URI must be the Supabase callback URL shown in Supabase's Google provider settings; Supabase's allowed redirect URLs must include the app callback route (localhost and exact production domain). See docs/AUTH_AND_TEAM_SETUP.md for the full setup checklist.

## Database change workflow
Keep database schema changes in `supabase/migrations/` and commit migration files to Git. Do not make ad-hoc schema edits directly in the hosted database once migration workflow is established. Review migration SQL, test locally where possible, and let one coordinated deployment path apply migrations. For a Free-plan hackathon setup, connect the repository to Supabase for main-branch migration deployment; Supabase preview database branching requires an eligible paid plan. Do not assume GitHub integration automatically deploys the Next.js application; Vercel handles application deployment separately.
