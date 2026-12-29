import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  EyeOff,
  FileCheck2,
  FileText,
  ListFilter,
  MessageCircleQuestion,
  MessageSquareQuote,
  Quote,
  ScanText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Workflow,
} from "lucide-react";
import { LandingNav } from "@/components/landing/landing-nav";
import { ProductPreview } from "@/components/landing/product-preview";
import { Logo } from "@/components/navigation/logo";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const WORKFLOW_STEPS = [
  {
    title: "Share the raw idea",
    description:
      "Paste a sentence or a paragraph in the client’s own words. No template, no specification, no cleanup.",
    output: "Initial idea captured",
  },
  {
    title: "AI extracts and classifies",
    description:
      "The Analyzer and Classifier turn the text into atomic requirements. Each one keeps its evidence and a clear classification.",
    output: "Traceable requirements",
  },
  {
    title: "Gaps and risks surface",
    description:
      "Missing details, ambiguous wording, contradictions, and dependencies appear before they become change requests.",
    output: "Gap and risk report",
  },
  {
    title: "Clients answer focused questions",
    description:
      "High-impact questions arrive in plain language. Every question explains why the answer matters and links to the requirement it affects.",
    output: "Validated answers",
  },
  {
    title: "Requirements get a human review",
    description:
      "Each item shows its source and classification. Approval stays a separate, explicit decision made by a person.",
    output: "Approved baseline",
  },
  {
    title: "Generate, audit, and export",
    description:
      "A structured project brief is built from reviewed evidence, audited for open items, and exported as a clean PDF.",
    output: "Audited project brief",
  },
];

const AGENTS = [
  {
    number: "01",
    icon: ScanText,
    title: "Requirement Analyzer",
    description:
      "Reads the idea as written and extracts atomic requirements with the sentence that supports each one. It does not invent screens, roles, or technology.",
    footer: "Extracts only what is stated",
  },
  {
    number: "02",
    icon: ListFilter,
    title: "Requirement Classifier",
    description:
      "Marks each item Confirmed, Unclear, Assumption, or Missing, with a reason. A suggestion never gets promoted to a fact.",
    footer: "Separates fact from inference",
  },
  {
    number: "03",
    icon: ShieldAlert,
    title: "Gap & Risk Agent",
    description:
      "Finds missing information, ambiguous wording, contradictions, external dependencies, and delivery risks — then suggests how to resolve each one.",
    footer: "Flags what the idea leaves out",
  },
  {
    number: "04",
    icon: MessageCircleQuestion,
    title: "Question Generator",
    description:
      "Turns gaps into plain-language questions, ordered by impact. Each question says why the answer changes the build.",
    footer: "Asks one decision at a time",
  },
  {
    number: "05",
    icon: BadgeCheck,
    title: "Answer Validation Agent",
    description:
      "Checks each client answer against the linked requirement, keeps the original wording, and flags vague or conflicting replies for follow-up.",
    footer: "Validates answers against evidence",
  },
  {
    number: "06",
    icon: FileCheck2,
    title: "Brief Generation & Audit Agent",
    description:
      "Assembles the brief from reviewed evidence, then audits it for missing sections, unsupported claims, and unapproved assumptions before export.",
    footer: "Audits before anything is shared",
  },
];

const BENEFITS = [
  {
    title: "Find scope gaps early",
    description:
      "Ambiguity, missing rules, and hidden dependencies surface before they turn into change requests.",
  },
  {
    title: "Spend less time on discovery admin",
    description:
      "Stop rewriting notes into specs. Start from structured, source-linked requirements you can review.",
  },
  {
    title: "Keep client conversations honest",
    description:
      "Every assumption stays labelled until the client decides. Nothing quietly becomes agreed scope.",
  },
  {
    title: "Hand over something clients can sign",
    description:
      "A clean brief with approvals, exclusions, constraints, and open items in one professional document.",
  },
];

const TRACEABILITY_RULES = [
  {
    icon: Quote,
    title: "Every requirement keeps its source",
    description:
      "A sentence from the idea or a client answer stays attached. You can always see why an item exists.",
  },
  {
    icon: EyeOff,
    title: "Assumptions stay labelled",
    description:
      "AI suggestions remain Assumptions — visibly separate from what the client actually said.",
  },
  {
    icon: UserCheck,
    title: "Approval is a human decision",
    description:
      "Classification and approval are tracked separately. Only an explicit review marks an item approved.",
  },
];

const DECISIONS = [
  { label: "Payment method", status: "Unclear", tone: "amber" as const },
  { label: "Pickup or delivery", status: "Contradiction", tone: "violet" as const },
  { label: "Lead time", status: "Needs decision", tone: "amber" as const },
  { label: "Refund policy", status: "Missing", tone: "rose" as const },
];

const HERO_PROOF = [
  { icon: ShieldCheck, label: "Traceable by design" },
  { icon: Workflow, label: "Six specialist agents" },
  { icon: FileText, label: "Client-ready brief" },
];

export function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#060711] text-slate-100">
      <LandingNav />

      <main>
        {/* ------------------------------- Hero ------------------------------- */}
        <section className="relative isolate overflow-hidden pb-20 pt-16 sm:pb-24 sm:pt-24">
          <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 -z-10" />
          <div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[-18rem] -z-10 h-[36rem] w-[58rem] max-w-[130vw] -translate-x-1/2 rounded-full bg-violet-600/25 blur-[130px]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute right-[-12rem] top-40 -z-10 size-[30rem] rounded-full bg-indigo-600/15 blur-[120px]"
          />

          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="mx-auto max-w-4xl text-center">
              <div className="fade-up inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/[0.08] px-3.5 py-1.5 text-xs font-medium text-violet-200 backdrop-blur">
                <Sparkles className="size-3.5 text-violet-300" aria-hidden />
                Evidence-based requirement engineering
              </div>

              <h1 className="fade-up mt-7 text-balance text-[2.65rem] font-semibold leading-[1.04] tracking-[-0.045em] text-white sm:text-6xl lg:text-[4.6rem]">
                Turn vague ideas into
                <span className="text-gradient block pb-1">briefs you can build with.</span>
              </h1>

              <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-7 text-slate-400 sm:text-lg sm:leading-8">
                Briefly AI analyses a client idea, surfaces what is missing, asks focused
                questions, and turns the answers into a validated, traceable project brief.
                Assumptions never quietly become requirements.
              </p>

              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/projects/new"
                  className={buttonStyles("primary", "lg", "w-full px-6 sm:w-auto")}
                >
                  Start a project – no sign-up
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link
                  href="/demo"
                  className={buttonStyles("secondary", "lg", "w-full px-6 sm:w-auto")}
                >
                  Open the sample project
                </Link>
              </div>
              <p className="mt-4 text-xs text-slate-500">
                No account and no password. Your idea goes through the six agents, or you can read a
                finished sample first.
              </p>

              <div className="mx-auto mt-10 flex max-w-2xl flex-col items-center justify-center gap-3 border-t border-white/[0.06] pt-7 text-[13px] text-slate-400 sm:flex-row sm:gap-8">
                {HERO_PROOF.map((item) => {
                  const Icon = item.icon;
                  return (
                    <span key={item.label} className="inline-flex items-center gap-2">
                      <Icon className="size-4 text-violet-300/90" aria-hidden />
                      {item.label}
                    </span>
                  );
                })}
              </div>
            </div>

            <ProductPreview />

            <div className="mt-14 flex flex-col items-center gap-4 text-center">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-500">
                Built for people who turn ideas into delivery plans
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {["Product studios", "Freelance consultants", "Agency delivery leads", "Internal product teams"].map(
                  (label) => (
                    <span
                      key={label}
                      className="rounded-full border border-white/[0.07] bg-white/[0.025] px-3.5 py-1.5 text-xs text-slate-400"
                    >
                      {label}
                    </span>
                  ),
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------- About ------------------------------- */}
        <section id="about" className="scroll-mt-20 border-t border-white/[0.06] py-24 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            {/* The banner is an animated SVG, which next/image does not optimise. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/briefly-banner.svg"
              width={1280}
              height={460}
              alt="A client message is sorted into a brief: confirmed, unclear and missing points are labelled, the client answers, and a person approves each one."
              className="h-auto w-full"
            />
            <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">
                  About
                </p>
                <h2 className="mt-4 text-balance text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">
                  Built for the moment before the work starts.
                </h2>
              </div>
              <div className="space-y-5 text-[15px] leading-7 text-slate-400">
                <p>
                  Freelancers and small teams often get a project as a short chat message or
                  email. The pages, the deadline and the definition of done are missing, and
                  both sides fill the gaps with different guesses.
                </p>
                <p>
                  Briefly AI reads that message, quotes what the client really said, and marks
                  what is unclear or missing. The client answers a short list of questions, a
                  person approves each requirement, and the team receives a brief it can build from.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------ Workflow ----------------------------- */}
        <section id="workflow" className="relative scroll-mt-20 border-t border-white/[0.06] py-24 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
              <div className="lg:sticky lg:top-28 lg:self-start">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">
                  How it works
                </p>
                <h2 className="mt-4 text-pretty text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
                  From one sentence to a signed-off brief.
                </h2>
                <p className="mt-5 max-w-md text-[15px] leading-7 text-slate-400">
                  Six deliberate steps. Each one produces a clear artefact you can inspect,
                  question, and approve before moving forward.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link href="/projects/new" className={buttonStyles("primary", "md")}>
                    Start a project
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                  <Link href="/demo" className={buttonStyles("secondary", "md")}>
                    Try the demo
                  </Link>
                </div>
              </div>

              <ol className="relative ml-4 border-l border-white/[0.09] sm:ml-5">
                {WORKFLOW_STEPS.map((step, index) => (
                  <li
                    key={step.title}
                    className="relative pb-10 pl-8 last:pb-0 sm:pl-10"
                  >
                    <span className="absolute -left-[18px] top-0 flex size-9 items-center justify-center rounded-full border border-violet-400/25 bg-[#0c0f20] font-mono text-[11px] font-medium text-violet-200 shadow-[0_0_0_6px_#060711]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="group rounded-2xl border border-white/[0.06] bg-white/[0.018] p-5 transition duration-300 hover:border-violet-400/20 hover:bg-white/[0.032] sm:p-6">
                      <h3 className="text-lg font-semibold tracking-tight text-white">
                        {step.title}
                      </h3>
                      <p className="mt-2.5 max-w-xl text-sm leading-6 text-slate-400">
                        {step.description}
                      </p>
                      <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-300">
                        <span className="size-1.5 rounded-full bg-violet-400" aria-hidden />
                        {step.output}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ---------------------------- Capabilities --------------------------- */}
        <section
          id="capabilities"
          className="relative scroll-mt-20 border-t border-white/[0.06] bg-white/[0.012] py-24 sm:py-28"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">
                Six specialist agents
              </p>
              <h2 className="mt-4 text-balance text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">
                One shared intelligence. Six focused jobs.
              </h2>
              <p className="mt-4 text-[15px] leading-7 text-slate-400">
                Each agent has a narrow responsibility and a typed output. Together they take
                an idea from raw text to an audited brief without losing the evidence.
              </p>
            </div>

            <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {AGENTS.map((agent) => {
                const Icon = agent.icon;
                return (
                  <Card key={agent.number} variant="interactive" className="flex flex-col p-6">
                    <div className="flex items-start justify-between">
                      <span className="flex size-11 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-200">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="font-mono text-[11px] tracking-wider text-slate-600">
                        {agent.number}
                      </span>
                    </div>
                    <h3 className="mt-5 text-[17px] font-semibold tracking-tight text-white">
                      {agent.title}
                    </h3>
                    <p className="mt-2.5 flex-1 text-sm leading-6 text-slate-400">
                      {agent.description}
                    </p>
                    <div className="mt-5 flex items-center gap-2 border-t border-white/[0.06] pt-4 text-xs text-slate-400">
                      <span className="size-1.5 rounded-full bg-violet-400" aria-hidden />
                      {agent.footer}
                    </div>
                  </Card>
                );
              })}
            </div>

            <p className="mt-7 text-center text-xs leading-5 text-slate-500">
              In production, all six agents work through one server-side AI service. API keys
              never reach the browser.
            </p>
          </div>
        </section>

        {/* ------------------------------ Benefits ----------------------------- */}
        <section id="benefits" className="scroll-mt-20 border-t border-white/[0.06] py-24 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid items-center gap-14 lg:grid-cols-[1fr_0.92fr]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">
                  Why Briefly AI
                </p>
                <h2 className="mt-4 max-w-xl text-balance text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">
                  Fewer surprises between the idea and the build.
                </h2>
                <p className="mt-5 max-w-lg text-[15px] leading-7 text-slate-400">
                  Most project surprises are born in the gap between what a client said and
                  what the team assumed. Briefly closes that gap with evidence, not guesswork.
                </p>

                <ul className="mt-9 space-y-6">
                  {BENEFITS.map((benefit) => (
                    <li key={benefit.title} className="flex gap-4">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-500/10 text-emerald-300">
                        <CheckCircle2 className="size-4" aria-hidden />
                      </span>
                      <div>
                        <h3 className="text-[15px] font-semibold text-white">{benefit.title}</h3>
                        <p className="mt-1.5 max-w-lg text-sm leading-6 text-slate-400">
                          {benefit.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative">
                <div
                  aria-hidden
                  className="absolute -inset-4 -z-10 rounded-[32px] bg-violet-600/10 blur-3xl"
                />
                <Card className="relative overflow-hidden p-6 sm:p-8">
                  <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-30" />
                  <div className="relative">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                        One sentence, four decisions
                      </p>
                      <Badge tone="neutral">Illustrative</Badge>
                    </div>

                    <div className="mt-5 rounded-2xl border border-white/[0.08] bg-[#090c19]/90 p-5">
                      <MessageSquareQuote className="size-5 text-violet-300" aria-hidden />
                      <p className="mt-3 text-[15px] font-medium leading-7 text-slate-100">
                        I want a website for my bakery where customers can order cakes online.
                      </p>
                      <p className="mt-2 text-xs text-slate-500">Initial client idea</p>
                    </div>

                    <div className="my-4 flex items-center justify-center">
                      <span className="flex size-8 items-center justify-center rounded-full border border-violet-400/25 bg-violet-500/10 text-violet-300">
                        <ArrowDown className="size-4" aria-hidden />
                      </span>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {DECISIONS.map((decision) => (
                        <div
                          key={decision.label}
                          className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5"
                        >
                          <p className="text-[13px] font-medium text-slate-100">{decision.label}</p>
                          <Badge tone={decision.tone} className="mt-2.5">
                            {decision.status}
                          </Badge>
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-violet-400/15 bg-violet-500/[0.07] px-4 py-3 text-xs leading-5 text-violet-100/80">
                      <EyeOff className="mt-0.5 size-3.5 shrink-0 text-violet-300" aria-hidden />
                      None of these decisions are treated as agreed until the client answers.
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------- Traceability --------------------------- */}
        <section id="traceability" className="scroll-mt-20 border-t border-white/[0.06] py-24 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="relative overflow-hidden rounded-[28px] border border-violet-400/20 bg-[#0b0c1e] p-7 shadow-[0_50px_120px_-50px_rgba(109,40,217,0.55)] sm:p-10 lg:p-14">
              <div
                aria-hidden
                className="pointer-events-none absolute -right-40 -top-52 size-[34rem] rounded-full bg-violet-600/20 blur-[110px]"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -bottom-56 -left-32 size-[30rem] rounded-full bg-indigo-600/15 blur-[110px]"
              />
              <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.16]" />

              <div className="relative grid gap-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-200">
                    <ShieldCheck className="size-3.5" aria-hidden />
                    Evidence-based traceability
                  </div>
                  <h2 className="mt-5 max-w-xl text-balance text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">
                    An assumption never becomes a requirement by accident.
                  </h2>
                  <p className="mt-5 max-w-lg text-[15px] leading-7 text-slate-300/80">
                    Generic AI tools blur what the client said with what the model guessed.
                    Briefly keeps them separate at every step — in the workspace, in review,
                    and in the final brief.
                  </p>

                  <div className="mt-9 space-y-6">
                    {TRACEABILITY_RULES.map((rule) => {
                      const Icon = rule.icon;
                      return (
                        <div key={rule.title} className="flex gap-4">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/10 text-violet-200">
                            <Icon className="size-[18px]" aria-hidden />
                          </span>
                          <div>
                            <h3 className="text-[15px] font-semibold text-white">{rule.title}</h3>
                            <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-400">
                              {rule.description}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col justify-center">
                  <div className="rounded-2xl border border-white/[0.09] bg-[#080a17]/85 p-5 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] backdrop-blur sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                        Trace chain
                      </p>
                      <span className="font-mono text-[11px] text-violet-300/80">REQ-010</span>
                    </div>

                    <div className="relative mt-5 space-y-0">
                      <div className="relative flex gap-4 pb-6">
                        <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-px bg-white/[0.09]" aria-hidden />
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.035] text-slate-400">
                          <Quote className="size-3.5" aria-hidden />
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
                            Initial idea
                          </p>
                          <p className="mt-1.5 text-sm leading-6 text-slate-300">
                            No security, privacy, or data-retention rules were stated.
                          </p>
                        </div>
                      </div>

                      <div className="relative flex gap-4 pb-6">
                        <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-px bg-white/[0.09]" aria-hidden />
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-violet-400/25 bg-violet-500/10 text-violet-200">
                          <FileText className="size-3.5" aria-hidden />
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
                            Requirement
                          </p>
                          <p className="mt-1.5 text-sm font-medium leading-6 text-slate-100">
                            Secure checkout and customer data handling
                          </p>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <Badge tone="violet">Assumption</Badge>
                            <Badge tone="amber">Pending review</Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-4">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-violet-400/25 bg-violet-500/10 text-violet-200">
                          <UserCheck className="size-3.5" aria-hidden />
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
                            Approval state
                          </p>
                          <p className="mt-1.5 text-sm leading-6 text-slate-300">
                            Not confirmed for scope. The brief shows this as an assumption
                            until the client approves it.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-xs leading-5 text-slate-400">
                    <ShieldCheck className="size-4 shrink-0 text-emerald-300" aria-hidden />
                    Classification and approval are always displayed as two separate facts.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------ Final CTA ---------------------------- */}
        <section className="relative border-t border-white/[0.06] py-24 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#0b0d1d] px-6 py-14 text-center sm:px-10 sm:py-20">
              <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-30" />
              <div
                aria-hidden
                className="pointer-events-none absolute left-1/2 top-1/2 -z-0 size-[36rem] max-w-[120vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/20 blur-[100px]"
              />
              <div className="relative mx-auto max-w-2xl">
                <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-violet-400/25 bg-violet-500/10 text-violet-200">
                  <Sparkles className="size-5" aria-hidden />
                </span>
                <h2 className="mt-6 text-balance text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
                  Ready to turn your next vague idea into a clear plan?
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-[15px] leading-7 text-slate-400">
                  Start with the idea as the client said it. Briefly will show you what is
                  clear, what is missing, and what needs a decision.
                </p>
                <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    href="/projects/new"
                    className={buttonStyles("primary", "lg", "w-full px-6 sm:w-auto")}
                  >
                    Start a project
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                  <Link
                    href="/demo"
                    className={buttonStyles("secondary", "lg", "w-full px-6 sm:w-auto")}
                  >
                    Open the demo
                  </Link>
                </div>
                <p className="mt-4 text-xs text-slate-500">
                  No account needed. Start with your idea, or explore the read-only demo first.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* -------------------------------- Footer ------------------------------- */}
      <footer className="border-t border-white/[0.06] bg-[#05060e]">
        <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/briefly-footer.svg"
            width={1280}
            height={244}
            loading="lazy"
            alt="A checklist on a desk, ticked off from request to brief and stamped as checked by a person: clear before you build."
            className="mb-14 h-auto w-full"
          />
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <Logo />
              <p className="mt-4 max-w-xs text-sm leading-6 text-slate-400">
                Requirement engineering that keeps every decision tied to evidence. Evidence
                in. Clarity out.
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-1.5 text-[11px] text-slate-400">
                <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
                Evidence-first by design
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                Product
              </p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link href="/projects/new" className="text-slate-400 transition hover:text-white">
                    Start a project
                  </Link>
                </li>
                <li>
                  <Link href="/demo" className="text-slate-400 transition hover:text-white">
                    Demo workspace
                  </Link>
                </li>
                <li>
                  <Link href="/admin" className="text-slate-400 transition hover:text-white">
                    Admin portal
                  </Link>
                </li>
                <li>
                  <Link href="/watch" className="text-slate-400 transition hover:text-white">
                    Demo video
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                Explore
              </p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a href="#workflow" className="text-slate-400 transition hover:text-white">
                    How it works
                  </a>
                </li>
                <li>
                  <a href="#capabilities" className="text-slate-400 transition hover:text-white">
                    Six specialist agents
                  </a>
                </li>
                <li>
                  <a href="#benefits" className="text-slate-400 transition hover:text-white">
                    Why Briefly AI
                  </a>
                </li>
                <li>
                  <a href="#traceability" className="text-slate-400 transition hover:text-white">
                    Evidence-based traceability
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-3 border-t border-white/[0.06] pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 Briefly AI. Turning ideas into clarity.</p>
            <p>Frontend demo · Mock data stays in your browser</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
