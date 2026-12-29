# System Architecture

## Architecture decision
Use one Next.js full-stack application. Next.js App Router provides the UI and Route Handlers, avoiding a separate Express server, separate CORS configuration, and multiple deployments.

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

## Layout
```text
src/
  app/(app)          client workspace
  app/admin          open review portal
  app/developer      team chooser and assigned projects
  app/demo           read-only sample project
  app/api            Route Handlers
  components         interface, grouped by feature
  lib/ai             Gemini client, schemas and the six agents
  lib/workflow       orchestrator
  lib/pdf            PDF brief
  lib/server         sessions, access checks, masking, rate limits, data access
supabase/            migrations and access tests
```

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

## Sessions and access
No page asks for a login.

- **Clients:** `src/proxy.ts` starts a Supabase anonymous session on the first visit and keeps it in HttpOnly cookies. Every project belongs to that guest. Row Level Security on projects and child tables checks the owner.
- **Admin portal:** open to visitors by design. `requireAdmin` gives the route a server-only database client. For anyone without the admin role it also turns on contact masking, which `route()` applies to every JSON reply. The PDF route masks its own content.
- **Role changes:** `requireSignedInAdmin` blocks them for visitors.
- **Developer teams:** `POST /api/developer/session` opens a session for the chosen team with a one-time link that the server creates and uses. Routes check `assigned_developer_id` before returning a project.

## Database change workflow
Keep database schema changes in `supabase/migrations/` and commit migration files to Git. Do not make ad-hoc schema edits directly in the hosted database once migration workflow is established. Review migration SQL, test locally where possible, and let one coordinated deployment path apply migrations. For a Free-plan hackathon setup, connect the repository to Supabase for main-branch migration deployment; Supabase preview database branching requires an eligible paid plan. Do not assume GitHub integration automatically deploys the Next.js application; Vercel handles application deployment separately.
