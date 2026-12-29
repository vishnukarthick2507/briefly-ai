# Local database integration tests

The integration tests run only against an isolated local Supabase stack. They
refuse to run when `NEXT_PUBLIC_SUPABASE_URL` is not `127.0.0.1` or `localhost`.

## Setup

1. Install Docker and the Supabase CLI (`npx supabase --version`).
2. Start the local stack:

   ```bash
   npx supabase start
   ```

3. Apply all migrations to the local test database:

   ```bash
   npx supabase db reset
   ```

   `db reset` rebuilds the local database from `supabase/migrations` and clears
   earlier local test data. It never touches staging or production.

4. Set the local public values in `.env.local` (or leave them unset: the test
   helper falls back to the values from `npx supabase status -o env`):

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<local anon key from supabase status>
   ```

   The service role key is read from `SUPABASE_SERVICE_ROLE_KEY` or from the
   local Supabase status output. Do not commit `.env.local`.

5. Run the suite:

   ```bash
   npm run test:integration
   ```

## What runs

- `workflow-db.test.ts` — guest profile creation, analysis persistence,
  answer effects, submission guards and RLS isolation.
- `email-notifications-local.test.ts` — notification logic with a mocked
  provider, plus schema, persistence and RLS checks on local Supabase.
- `gemini-real.test.ts` — skipped unless `RUN_REAL_GEMINI=1`; this calls the
  external Gemini API and is not part of the database suite.

## Safety

- The local stack is separate from production and staging projects.
- Synthetic accounts use `@example.test` emails and are deleted after each run.
- Local email capture (Mailpit) is available at http://127.0.0.1:54324.
