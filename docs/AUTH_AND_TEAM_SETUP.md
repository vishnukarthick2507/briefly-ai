# Authentication & Team Setup

## Authentication decision
Use Supabase Auth with Google OAuth as the primary sign-in option and email/password as a fallback. Do not build custom password storage or custom JWT issuance. Supabase Auth owns identity, credential verification, access tokens, refresh tokens, and session lifecycle.

## Official setup links
- Create a Supabase project: https://supabase.com/dashboard/new
- Supabase Google provider guide: https://supabase.com/docs/guides/auth/social-login/auth-google
- Supabase Next.js SSR guide: https://supabase.com/docs/guides/auth/server-side/nextjs
- Google Cloud Console: https://console.cloud.google.com/
- Google OAuth documentation: https://developers.google.com/identity/protocols/oauth2
- GitHub repository: https://github.com/vishnukarthick2507/briefly-ai

## Supabase setup
1. One designated project owner creates the Supabase organization/project for Briefly AI.
2. Choose a nearby supported region for the team and expected users. Keep the region fixed after project setup.
3. In Project Settings → API, copy the project URL and publishable/anon key for the app's public Supabase client configuration. Keep the service_role/secret key private and server-only; prefer not to use it for normal user requests.
4. In Authentication → URL Configuration, set the local Site URL to http://localhost:3000 during development. Add the deployed HTTPS origin after deployment.
5. Add exact redirect URLs for local development and production, for example http://localhost:3000/auth/callback and https://YOUR-DOMAIN/auth/callback. Replace the production placeholder with the actual deployment domain. Do not use broad wildcard redirects in production.
6. In Authentication → Providers, enable Google after completing the Google Cloud OAuth client setup.

## Google Cloud OAuth setup
1. Open Google Cloud Console and create/select a dedicated Briefly AI project.
2. Configure the OAuth consent screen / Google Auth Platform branding, audience, and contact details. Use the correct audience and publish/verification settings required by the intended testers.
3. Create an OAuth Client ID with application type Web application.
4. In Supabase Authentication → Providers → Google, copy the Supabase callback URL shown by the dashboard.
5. Add that exact Supabase callback URL to Google OAuth client's Authorized redirect URIs. Do not substitute the app's /auth/callback URL here: Google redirects to Supabase first.
6. Copy the Google Client ID and Client Secret into the Supabase Google provider fields and save.
7. In Supabase, configure the app's allowed redirect URLs separately: http://localhost:3000/auth/callback and the actual production callback URL.
8. Test sign-in with each teammate's Google account and verify the browser returns to the expected app route.

## Application sign-in flow
1. User clicks Continue with Google on the sign-in page.
2. Browser Supabase client starts OAuth and redirects to Google.
3. Google authenticates the user and redirects to Supabase's provider callback URL.
4. Supabase validates the OAuth response and redirects to the app's /auth/callback route with the authorization code.
5. The Next.js callback route exchanges the code for a Supabase session using the server-side Supabase SSR client and writes the session cookies.
6. Protected server pages and Route Handlers read/refresh the session and obtain the authenticated user.
7. Every project operation checks that the project belongs to the authenticated user. PostgreSQL RLS provides a second enforcement layer.
8. Sign-out calls Supabase signOut and clears the session cookies.

## Required application routes and components
- /login: Google sign-in button and email/password fallback.
- /signup: email/password registration fallback; Google can also create an account on first sign-in.
- /auth/callback: server route to exchange OAuth authorization code for a session.
- /auth/signout: server action or route to sign out and clear cookies.
- /forgot-password and /reset-password: email recovery flow if email/password is enabled.
- Protected /dashboard and /projects routes.
- Server-side Supabase client using @supabase/ssr; browser client only for browser-safe authenticated interactions.

## Environment variables
Use .env.local locally and deployment environment settings in Vercel. Example names:
```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
GEMINI_API_KEY=
```
The Supabase publishable/anon key is intended for client initialization when RLS is correctly configured. Never expose SUPABASE_SERVICE_ROLE_KEY, secret keys, Google Client Secret, or Gemini API key in NEXT_PUBLIC variables or browser bundles. If a service-role key is ever needed for a narrowly scoped admin task, keep it server-only and do not use it to bypass per-user authorization.

## Security requirements
- Enable RLS on every table containing user/project data before connecting the app.
- Add projects.user_id referencing auth.users(id). Set it from the verified session on the server; never trust a user_id supplied by the browser.
- Child records must be accessible only when their parent project belongs to auth.uid().
- Use the user's session-scoped Supabase client for ordinary reads/writes so RLS applies.
- Check authentication and project ownership in every Route Handler, including PDF export and AI operations.
- Validate redirect destinations and allow only configured callback URLs.
- Never log OAuth codes, access/refresh tokens, passwords, secrets, or full authorization headers.
- Do not commit .env.local, OAuth secrets, API keys, or production data.

## GitHub team collaboration
1. Repository owner opens https://github.com/vishnukarthick2507/briefly-ai/settings/access.
2. Invite each teammate by their GitHub username or verified email as a collaborator. Grant Write access for contributors; reserve Admin access for the repository owner only.
3. Each teammate accepts the GitHub invitation and clones the repository.
4. Each person creates a feature branch, pushes commits, and opens a pull request to main. Do not have all six people push directly to main.
5. Enable branch protection / a ruleset for main if available: require pull requests and at least one review where practical. For a short hackathon, the owner can review and merge quickly.

## Supabase team access and secrets
- Keep one designated Supabase project owner. Invite only teammates who genuinely need dashboard access through Supabase organization/project access; give the least privilege available.
- Do not share one person's Google password, Supabase password, or personal access token.
- Do not put credentials in GitHub issues, commits, chat messages, screenshots, or .env.example.
- Share local development secrets through an approved password manager or secure secret-sharing method. Each developer stores them in an ignored .env.local file.
- Set production variables in Vercel Project → Settings → Environment Variables. Restrict production secrets to project maintainers.
- If any secret is committed or exposed, rotate it immediately; deleting the commit alone is not enough.

## Definition of done
Google sign-in works locally and on the deployed HTTPS domain; callback URLs are exact; sessions persist and sign-out works; unauthenticated API calls are rejected; one user cannot read or modify another user's projects; RLS tests pass; no secret is present in Git history.