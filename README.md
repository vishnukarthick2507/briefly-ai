# Briefly AI

AI-powered requirement engineering platform that turns vague client ideas into validated, traceable, development-ready project briefs.

## Core principle
AI assumptions must never silently become confirmed client requirements. Each requirement keeps source evidence and a separate client approval state.

## MVP journey
Idea → requirement extraction → classification → gap/risk analysis → clarification questions → answer validation → client review → brief generation and audit → PDF export.

## Six logical agents
1. Requirement Analyzer
2. Requirement Classifier
3. Gap & Risk Agent
4. Question Generator
5. Answer Validation Agent
6. Brief Generation & Audit Agent

The MVP uses one shared Gemini integration behind a server-side orchestrator. The six agents are separate logical modules with distinct responsibilities and typed outputs; adjacent stages may be batched into fewer model calls.

## Proposed stack
- Next.js 16 App Router + TypeScript (frontend and backend Route Handlers)
- Google Gemini API (server-side only)
- Supabase PostgreSQL
- Zod, Tailwind CSS, PDFKit
- GitHub and Vercel

## Supabase setup
The repository includes `supabase/config.toml` and an initial migration at `supabase/migrations/20261217000000_initial_schema.sql`. The migration creates user-owned projects, requirements, questions, answers, and briefs, and enables owner-scoped RLS policies. Review and test migrations before applying them to the hosted project.

To connect the repository to Supabase, open Project Settings → Integrations → GitHub Integration, authorize Supabase, select this repository, set Working directory to `.`, and enable the integration. This is separate from connecting GitHub to ChatGPT. See [Supabase GitHub integration docs](https://supabase.com/docs/guides/deployment/branching/github-integration).

## Documentation
- [Project Plan](docs/PROJECT_PLAN.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Agent Specifications](docs/AGENT_SPECIFICATIONS.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Contracts](docs/API_CONTRACTS.md)
- [Six-Person Team Tasks](docs/TEAM_TASKS.md)
- [Google Authentication & Team Setup](docs/AUTH_AND_TEAM_SETUP.md)

## Authentication
Use Supabase Auth with Google OAuth as the primary sign-in option and email/password as a fallback. See [Authentication & Team Setup](docs/AUTH_AND_TEAM_SETUP.md) for Google Cloud, Supabase, redirect URL, GitHub collaboration, and secret-sharing instructions. Project ownership must be enforced by server checks and PostgreSQL RLS.

## Security
Never commit .env.local, Google OAuth secrets, API keys, Supabase service-role keys, or real client data. Keep secrets server-side. See .env.example for variable names only.

## Current stage
Planning and technical contracts. Application implementation has not yet been added.