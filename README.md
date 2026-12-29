# Briefly AI · Clear project briefs from rough requests
mmmm
<p align="center">
  <img src="./public/briefly-banner.svg" alt="Know what your client means before you build. The message “Build a modern website for my bakery, quickly.” is sorted into a brief: the website is confirmed, the style and date are unclear, and the budget is missing. The client answers, then a person approves all four points." width="100%" />
</p>
<p align="center">
  <a href="https://briefly-ai-three.vercel.app/"><img src="./docs/icons/client-login.svg" width="220" height="56" alt="Client login" /></a>
  &nbsp;&nbsp;
  <a href="https://briefly-ai-three.vercel.app/admin"><img src="./docs/icons/admin-login.svg" width="220" height="56" alt="Admin login" /></a>
</p>
<p align="center">
  <sub>Both open straight away. No account, password or login is needed. You can also look at the <a href="https://briefly-ai-three.vercel.app/demo">sample project</a>.</sub>
</p>
<p align="center">
  <a href="https://github.com/vishnukarthick2507/briefly-ai/actions/workflows/quality.yml"><img src="https://github.com/vishnukarthick2507/briefly-ai/actions/workflows/quality.yml/badge.svg?branch=main" alt="Quality checks" /></a>
  <a href="./LICENSE"><img src="./docs/icons/license-mit.svg" width="82" height="20" alt="MIT license" /></a>
</p>

## Demo video

https://github.com/user-attachments/assets/bb4cfa0b-e45c-4bc2-80c5-5790a358e7b2

Press play to watch the two-minute demo with subtitles. GitHub starts videos muted, so select the speaker icon for audio. If the player does not load, [watch it on the live site](https://briefly-ai-three.vercel.app/watch).

## About

**Briefly AI turns a client's rough message into a clear project brief that both sides can check.** It is for freelancers, small agencies and the clients who hire them.

You paste the message as it was sent. Six AI agents pick out each requirement, keep the client's own words beside it, and label it as confirmed, assumption, unclear or missing. The app then prepares questions for the gaps. The AI never approves anything. Only a person can approve, edit or reject a point, and the PDF marks any point that is still waiting for approval.

| Side | Who it is for | What they do there |
| --- | --- | --- |
| [Client side](https://briefly-ai-three.vercel.app/) | Clients and freelancers | Paste a request, answer questions, review each point and download the brief |
| [Admin side](https://briefly-ai-three.vercel.app/admin) | The person running the projects | Review submissions, accept or reject them, assign a team and follow progress |
| [Developer side](https://briefly-ai-three.vercel.app/developer/teams) | Development teams | See the projects assigned to their team |

None of them asks for a login, because the hackathon committee asked for open access. Briefly AI was built by a team of six for the final round of the hackathon.

## Why we built it

“Build a modern website for my bakery, quickly” sounds clear until the work starts. Which pages? By what date? What is the budget? Freelancers and small teams often fill those gaps with guesses, and the disagreement comes later as rework.

We wanted one rule to hold everywhere: **an AI suggestion must never quietly become something the client agreed to.** So the app keeps two separate facts about every requirement: how well the client's own words support it, and whether a person approved it.

## What you can do

Say a client sends you this: **“Build a modern website for my bakery, quickly.”** Briefly AI helps you see what that message really tells you:

| In the message | What it means | What you do next |
| --- | --- | --- |
| “website for my bakery” | ✅ **Confirmed.** The client said it. | Approve it |
| “modern” | 🟠 **Unclear.** It could mean anything. | Ask which style they like |
| “quickly” | 🟠 **Unclear.** There is no date. | Ask for the deadline |
| Nothing about money | 🔴 **Missing.** Nobody mentioned it. | Ask for the budget |

### If you are the client or the freelancer

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/paste.svg" alt="A rough message being written on paper" width="100%" /><br />
      <b>Start with a messy message</b><br />
      Paste the request exactly as it was sent. You do not need to tidy it up.
    </td>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/evidence.svg" alt="A requirement linked back to the words it came from" width="100%" /><br />
      <b>See where each point came from</b><br />
      Every requirement sits next to the client’s own words, so you can check it.
    </td>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/gaps.svg" alt="A sticky note marking a missing budget" width="100%" /><br />
      <b>Find what is missing</b><br />
      Gaps and risks show up before work starts, when they are still cheap to fix.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/questions.svg" alt="A question and its answer" width="100%" /><br />
      <b>Ask better questions</b><br />
      Each question explains why it matters. If the answer is still vague, the app asks again.
    </td>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/decide.svg" alt="One item approved and another crossed out" width="100%" /><br />
      <b>Keep the final say</b><br />
      You approve, edit or reject every point. The AI cannot approve anything.
    </td>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/brief.svg" alt="A finished project brief saved as a PDF" width="100%" /><br />
      <b>Share one clear brief</b><br />
      Download a PDF that both sides can agree on. Open points stay visible in it.
    </td>
  </tr>
</table>

<p align="center">
  <img src="./docs/images/client-questions.png" alt="The Questions page for a bakery project, showing a high-priority question with the reason it matters and a box for the answer." width="100%" />
  <br /><sub>A real question from the app, with the reason it matters.</sub>
</p>

### If you are the admin

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/assign.svg" alt="A new submission moving to a team" width="100%" /><br />
      <b>Accept and assign together</b><br />
      Read the brief, pick one of ten teams and accept it in one step. You can also reject it with a reason.
    </td>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/messages.svg" alt="A client chat beside a locked team chat" width="100%" /><br />
      <b>Keep team talk private</b><br />
      Message the client in one place and your team in another. Clients cannot see team notes.
    </td>
    <td width="33%" valign="top">
      <img src="./docs/icons/features/progress.svg" alt="A project moving through its stages" width="100%" /><br />
      <b>Follow every project</b><br />
      See the status of each project and a record of who did what, and when.
    </td>
  </tr>
</table>

Teams have their own [developer portal](https://briefly-ai-three.vercel.app/developer/teams), which shows only the projects assigned to them.

## User guide

### For clients

1. Open the [live site](https://briefly-ai-three.vercel.app/) and choose **Start a project**. A private guest workspace opens in your browser.
2. Paste the request as it was written. Do not tidy it up first.
3. Open **Questions** and answer what you can. Skipping is fine. Skipped items stay listed as open.
4. Open **Review** and approve, edit or reject each requirement.
5. Open **Project brief**, choose **Generate project brief**, then download the PDF or choose **Submit for review**.

Your projects belong to the browser you used. Clearing its cookies removes your access to them, so download the PDF if you want to keep a copy.

### For administrators

1. Open the [admin portal](https://briefly-ai-three.vercel.app/admin).
2. Choose a project under **Submissions** and read the brief with **Preview PDF**.
3. Pick a team and choose **Accept & Assign**, or choose **Reject** and give a reason. The client sees the decision in the project conversation.
4. Set the status to **In development**.
5. Use **Internal messages** for the team and the shared conversation for the client.

<p align="center">
  <img src="./docs/images/admin-project.png" alt="The admin project page with the team selector, the Accept and Reject buttons, the client's request and the submitted requirements." width="100%" />
</p>

### Read the audit verdict

| Verdict | Meaning |
| --- | --- |
| **Audit passed** | The audit found nothing open. |
| **Needs review** | The brief is usable, but some items are still open. They are listed in the brief. |
| **Blocked** | Something important is missing or contradicts itself. Resolve it first. |

## The three final-round improvements

| Improvement | Where to see it |
| --- | --- |
| **1. Live analysis on the server.** Six agents with separate jobs run through Gemini. Every reply is checked against a Zod schema, and answers are checked for meaning, not only for being filled in. | [`src/lib/ai/agents`](src/lib/ai/agents), [`orchestrator.ts`](src/lib/workflow/orchestrator.ts) |
| **2. Saved projects in private workspaces.** Supabase gives each visitor a guest session. Projects are stored in Postgres, and Row Level Security keeps one client's projects away from another's. | [`supabase/migrations`](supabase/migrations), [`proxy.ts`](src/proxy.ts) |
| **3. PDF export on the server.** The PDF carries the audit verdict and a table that links each requirement to its source. The project owner, the assigned team and the admin portal can open it. | [`brief-pdf.ts`](src/lib/pdf/brief-pdf.ts) |

Our Round 2 plan for improvement 2 named accounts with Google sign-in. The committee asked for a site without a login, so guest workspaces replace them.

## How it works

<p align="center">
  <img src="./docs/images/how-it-works.svg" alt="An animated workflow that runs step by step: client's message, Requirement Analyzer, Requirement Classifier, Gap and Risk Agent, Question Generator, client answers, Answer Validation, human review, Brief and Audit, then PDF and submission. Unclear answers go back to the Question Generator." width="100%" />
</p>

The workflow above replays one example request. Six AI agents each do one job, an unclear answer goes back for another question, and only a person can approve the requirements.

<details>
<summary><b>Read the steps as text</b></summary>

| Step | Who | What happens |
| --- | --- | --- |
| **1. Client's message** | Client | Writes the request in their own words |
| **2. Requirement Analyzer** | AI agent | Picks out each separate need and the words it came from |
| **3. Requirement Classifier** | AI agent | Labels each one as confirmed, assumption, unclear or missing |
| **4. Gap and Risk Agent** | AI agent | Lists what the request leaves out and what could go wrong |
| **5. Question Generator** | AI agent | Turns the gaps into questions for the client |
| **6. Client answers** | Client | Answers, skips or marks a question as undecided |
| **7. Answer Validation** | AI agent | Checks whether each answer settles the question. If not, it goes back to step 5 |
| **8. Human review** | Person | Approves, edits or rejects every requirement |
| **9. Brief and Audit** | AI agent | Writes the brief and checks it for open points |
| **10. PDF and submission** | Client | Downloads the PDF and submits the brief for review |

</details>

The browser never talks to Gemini or the database directly. Every request goes through a Next.js route that checks the session, the input and what the caller may see. The database then applies its own access rules.

## Technology stack

<table align="center">
  <tr>
    <th align="left" width="24%">Interface</th>
    <td align="center" width="19%"><img src="./docs/icons/stack/react.svg" width="44" height="44" alt="" /><br /><sub><b>React 19</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/typescript.svg" width="44" height="44" alt="" /><br /><sub><b>TypeScript</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/tailwindcss.svg" width="44" height="44" alt="" /><br /><sub><b>Tailwind CSS</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/lucide.svg" width="44" height="44" alt="" /><br /><sub><b>Lucide icons</b></sub></td>
  </tr>
  <tr>
    <th align="left" width="24%">App and AI</th>
    <td align="center" width="19%"><img src="./docs/icons/stack/nextdotjs.svg" width="44" height="44" alt="" /><br /><sub><b>Next.js 16</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/nodedotjs.svg" width="44" height="44" alt="" /><br /><sub><b>Node.js</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/googlegemini.svg" width="44" height="44" alt="" /><br /><sub><b>Google Gemini</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/zod.svg" width="44" height="44" alt="" /><br /><sub><b>Zod</b></sub></td>
  </tr>
  <tr>
    <th align="left" width="24%">Hosting and data</th>
    <td align="center" width="19%"><img src="./docs/icons/stack/vercel.svg" width="44" height="44" alt="" /><br /><sub><b>Vercel</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/supabase.svg" width="44" height="44" alt="" /><br /><sub><b>Supabase</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/postgresql.svg" width="44" height="44" alt="" /><br /><sub><b>PostgreSQL</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/upstash.svg" width="44" height="44" alt="" /><br /><sub><b>Upstash Redis</b></sub></td>
  </tr>
  <tr>
    <th align="left" width="24%">Quality and releases</th>
    <td align="center" width="19%"><img src="./docs/icons/stack/vitest.svg" width="44" height="44" alt="" /><br /><sub><b>Vitest</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/playwright.svg" width="44" height="44" alt="" /><br /><sub><b>Playwright</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/eslint.svg" width="44" height="44" alt="" /><br /><sub><b>ESLint</b></sub></td>
    <td align="center" width="19%"><img src="./docs/icons/stack/githubactions.svg" width="44" height="44" alt="" /><br /><sub><b>GitHub Actions</b></sub></td>
  </tr>
</table>

<details>
<summary><b>What each part does</b></summary>

| Part | Technology | What it does |
| --- | --- | --- |
| **Interface** | React, TypeScript, Tailwind CSS, Lucide | Client workspace, admin portal, developer portal and landing page |
| **App structure** | Next.js App Router and Route Handlers | Pages and the server API in one project |
| **Analysis** | Google Gemini | Runs on the server only. The key never reaches the browser |
| **Validation** | Zod | Checks user input and every AI reply |
| **Sessions** | Supabase Auth | Guest and team sessions in HttpOnly cookies, without passwords |
| **Database** | PostgreSQL on Supabase | Projects, answers, briefs and history, with Row Level Security |
| **PDF** | PDFKit | Builds the brief on the server |
| **Rate limits** | Upstash Redis | Shared limits for new projects and AI requests |
| **Email** | Resend, optional | Submission and assignment emails |
| **Checks** | ESLint, Vitest, pgTAP, Playwright | Code, logic, database rules and browser tests |

</details>

## Privacy, safety and responsible design

- **People decide.** Approval is a separate human action. The brief keeps skipped and undecided questions visible.
- **Evidence first.** Requirements keep the client's original words. Items without support are labelled.
- **What the AI receives.** The request and answers are sent to Google Gemini for analysis. Do not enter passwords, payment details or other sensitive data.
- **The admin side is open on purpose.** Anyone with the link can review and act on submissions, as the hackathon asked. The server hides email addresses and phone numbers in what it sends to visitors. Names and project text stay visible, so use invented details when you try the app.
- **Private notes stay private from clients.** Clients cannot read admin notes or internal messages in their workspace. The database enforces this, not only the page.
- **Accessibility.** Forms have labels, controls work from the keyboard, and the layout works on phones. The banners stop moving when the device asks for reduced motion.

## Security protections and checks

- Row Level Security limits each guest to their own projects. Teams see only what is assigned to them.
- Visitors cannot change anyone's role, and the old password endpoints have been removed.
- Status changes follow a fixed list enforced in the database, so nobody can skip the review step.
- Session cookies use HttpOnly, SameSite and Secure settings.
- Project creation and AI requests are rate limited. Production refuses requests if the shared limiter is not configured.
- Responses include a Content Security Policy, transport security, frame and content-type protection.
- Secrets are read from the environment. Environment files are excluded from Git.

Checks run on a local copy of this release on December 28, 2026:

| Check | Observed result |
| --- | --- |
| Code style (ESLint) | 0 errors, 19 warnings |
| Unit tests (Vitest) | 89 of 89 passed |
| Database access rules (pgTAP) | 42 of 42 passed |
| Integration tests, local database | 34 passed, 1 skipped because it needs a Gemini key |
| Browser tests (Playwright) | 7 of 7 passed: guest privacy, sample project, full handover, rejection, hidden contact details, no login, and admin pages on desktop and phone |
| Known vulnerabilities in production packages (npm audit) | 0 found |
| Production build | Succeeded |

These results describe one release on a local setup. They are not a guarantee against every fault. The live Gemini service was not part of this run.

## Known limitations

- The quality of the analysis depends on the AI model. It can misread a request, which is why a person reviews every item.
- English works best. The PDF uses standard fonts, so text in other scripts, such as Tamil, may not print correctly.
- Anyone who opens the admin portal can accept, reject or reassign a submission.
- A guest workspace lives in one browser. There is no way to open it on another device.
- Email addresses are hidden from visitors wherever they appear. A phone number typed into the request text is not.
- Messages refresh every few seconds and are not real time.
- Emails need a Resend account. Without one, they are recorded as not configured.

## Roadmap

| When | What |
| --- | --- |
| **Next** | Optional accounts so a client can return on another device, a protected admin side for real use, and side-by-side comparison of brief versions |
| **Later** | Tamil and Hindi support in the app and the PDF, file attachments, and import from email |
| **Exploring** | Effort estimates based on approved requirements, and links to issue trackers |

## Run it on your own computer

You only need this to work on the code. To use the app, [open the live site](https://briefly-ai-three.vercel.app/).

**You need** [Git](https://git-scm.com/), [Node.js](https://nodejs.org/) 22.13 or later, [Docker](https://www.docker.com/) for the local database, and a [Gemini API key](https://aistudio.google.com/apikey).

**1. Get the code**

~~~sh
git clone https://github.com/vishnukarthick2507/briefly-ai.git
cd briefly-ai
npm ci
~~~

**2. Start the local database**

~~~sh
npx supabase start
~~~

This applies every migration and prints a local URL and keys.

**3. Add your settings**

Copy `.env.example` to `.env.local`, then fill in the URL and keys from step 2 and your Gemini key. Git ignores this file.

**4. Start the app**

~~~sh
npm run dev
~~~

Open <http://localhost:3000> for the client side, <http://localhost:3000/admin> for the admin side and <http://localhost:3000/developer/teams> for the developer portal. There are no accounts to set up.

<details>
<summary><b>Settings</b></summary>

| Setting | Needed | Purpose |
| --- | --- | --- |
| NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY | Yes | Database and guest sessions. The anon key is public by design |
| GEMINI_API_KEY | Yes | Analysis. Without it, projects are saved as drafts |
| SUPABASE_SERVICE_ROLE_KEY | Yes | Server-only key for the admin and developer portals |
| NEXT_PUBLIC_APP_URL | Yes | Address used in email links |
| UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN | In production | Shared rate limits |
| RESEND_API_KEY, EMAIL_FROM | No | Email delivery |
| GEMINI_MODEL | No | Use a different Gemini model |

If the Supabase settings are empty, the app runs a labelled demo that keeps data in the browser.

</details>

## Build and deploy

The site runs on Vercel. For your own copy, import the repository in Vercel and add the settings above. Turn on **Anonymous sign-ins** in Supabase Auth, because guest workspaces depend on it. Link your Supabase project, back it up, then apply migrations:

~~~sh
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --dry-run
npx supabase db push
~~~

## Useful commands and files

~~~sh
npm run lint            # code style
npm test                # unit tests
npx supabase test db    # database access rules
npm run test:integration # database workflow, local database only
npm run test:e2e        # browser tests, local database only
npm run build
~~~

| Location | What it contains |
| --- | --- |
| `src/app` | Pages and API routes. `(app)` is the client workspace, `admin` is the admin portal, `developer` is the developer portal, `demo` is the sample project |
| `src/components` | Interface, grouped by feature |
| `src/lib/ai` | Gemini client, reply schemas and the six agents |
| `src/lib/workflow` | The order the agents run in |
| `src/lib/pdf` | PDF brief |
| `src/lib/server` | Sessions, access checks, contact masking, rate limits and data access |
| `supabase` | Migrations and access tests |
| `tests` | Unit, integration and browser tests |
| `docs` | Architecture, API and database notes, and the demo video's [subtitles](docs/briefly-ai-demo.srt) |
| `public` | Banners and the [demo video](public/briefly-ai-demo.mp4) |

More detail: [architecture](docs/SYSTEM_ARCHITECTURE.md) · [agents](docs/AGENT_SPECIFICATIONS.md) · [database](docs/DATABASE_SCHEMA.md) · [API](docs/API_CONTRACTS.md)

## AI tools and reused material

- **Google Gemini** runs the analysis inside the product.
- **Claude Code** helped with the final-round fixes, tests, this README, the banners and the demo video.
- The demo video uses a synthetic voice, Kokoro. It was recorded on a local copy with invented people and an invented bakery. The analysis shown was produced by a local model, Gemma, standing in for Gemini.
- Icons come from Lucide and Simple Icons. Open-source packages are listed in [`package.json`](package.json) and keep their own licences.

## Contributors

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/lolsico9t5">
        <img src="https://github.com/lolsico9t5.png" width="80" alt="Benjamin Franklin A" /><br />
        <sub><b>Benjamin Franklin A</b></sub>
      </a><br />
      <sub>@lolsico9t5</sub>
    </td>
    <td align="center">
      <a href="https://github.com/tkkalaiselvam-droid">
        <img src="https://github.com/tkkalaiselvam-droid.png" width="80" alt="Kalaiselvam T.K" /><br />
        <sub><b>Kalaiselvam T.K</b></sub>
      </a><br />
      <sub>@tkkalaiselvam-droid</sub>
    </td>
    <td align="center">
      <a href="https://github.com/Vishwaruban-S">
        <img src="https://github.com/Vishwaruban-S.png" width="80" alt="Vishwaruban S" /><br />
        <sub><b>Vishwaruban S</b></sub>
      </a><br />
      <sub>@Vishwaruban-S</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="https://github.com/10divyashree11-ui">
        <img src="https://github.com/10divyashree11-ui.png" width="80" alt="Divyashree" /><br />
        <sub><b>Divyashree</b></sub>
      </a><br />
      <sub>@10divyashree11-ui</sub>
    </td>
    <td align="center">
      <a href="https://github.com/mayaa-77">
        <img src="https://github.com/mayaa-77.png" width="80" alt="Mayaa" /><br />
        <sub><b>Mayaa</b></sub>
      </a><br />
      <sub>@mayaa-77</sub>
    </td>
    <td align="center">
      <a href="https://github.com/vishnukarthick2507">
        <img src="https://github.com/vishnukarthick2507.png" width="80" alt="Vishnu Karthick" /><br />
        <sub><b>Vishnu Karthick</b></sub>
      </a><br />
      <sub>@vishnukarthick2507</sub>
    </td>
  </tr>
</table>

## License

Briefly AI is released under the [MIT License](LICENSE). You can use, change and share the code, as long as you keep the copyright and license notice. Packages and icons made by others keep their own licenses.

© 2026 The Briefly AI team

<p align="center">
  <img src="./public/briefly-footer.svg" alt="A pen ticks off request, requirements, questions, review and brief, then a stamp marks the sheet as checked by a person." width="100%" />
</p>
