import {
  FileText,
  LayoutGrid,
  ListChecks,
  MessageCircleQuestion,
  Quote,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Logo } from "@/components/navigation/logo";

const PREVIEW_NAV = [
  { label: "Overview", icon: LayoutGrid, active: true },
  { label: "Requirements", icon: ListChecks, count: "10" },
  { label: "Questions", icon: MessageCircleQuestion, count: "3" },
  { label: "Risks & gaps", icon: ShieldAlert, count: "6" },
  { label: "Project brief", icon: FileText },
];

const PREVIEW_REQUIREMENTS = [
  {
    code: "REQ-001",
    title: "Public bakery website",
    description: "A public-facing website where customers can learn about the bakery and start a cake order.",
    status: "Confirmed",
    statusTone: "green" as const,
    approval: "Approved",
    approvalTone: "green" as const,
    evidence: "“I want a website for my bakery”",
  },
  {
    code: "REQ-004",
    title: "Online payment method",
    description: "Paying online is mentioned, but the provider and payment timing are not decided.",
    status: "Unclear",
    statusTone: "amber" as const,
    approval: "Pending review",
    approvalTone: "amber" as const,
    evidence: "“I think customers should be able to pay online…”",
  },
  {
    code: "REQ-009",
    title: "Order cancellation and refund policy",
    description: "Needed before checkout terms can be written. Not stated in the initial idea.",
    status: "Missing",
    statusTone: "rose" as const,
    approval: "Pending review",
    approvalTone: "amber" as const,
    evidence: "No source found in the initial idea.",
  },
  {
    code: "REQ-010",
    title: "Secure checkout and customer data handling",
    description: "Suggested by the AI. The client has not confirmed security or retention rules.",
    status: "Assumption",
    statusTone: "violet" as const,
    approval: "Pending review",
    approvalTone: "amber" as const,
    evidence: "AI inference — not a client statement.",
  },
];

const ANSWER_OPTIONS = [
  "Online card payment at checkout",
  "Cash on pickup",
  "Both online card and cash on pickup",
];

export function ProductPreview() {
  return (
    <div className="hero-stage relative mx-auto mt-16 max-w-6xl sm:mt-20">
      <div
        aria-hidden
        className="absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[40px] bg-violet-600/20 blur-[90px]"
      />
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0a0c19]/95 p-1.5 shadow-[0_50px_120px_-35px_rgba(0,0,0,0.95)] ring-1 ring-black/60 backdrop-blur">
        {/* Window bar */}
        <div className="flex h-11 items-center gap-3 px-3 sm:px-4">
          <div className="flex gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/10" />
            <span className="size-2.5 rounded-full bg-white/[0.07]" />
          </div>
          <div className="mx-auto hidden min-w-0 items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-500 sm:flex">
            <span className="size-1.5 rounded-full bg-emerald-400/80" aria-hidden />
            app.briefly.ai/projects/hearth-and-crumb
          </div>
          <Badge tone="violet" className="ml-auto sm:ml-0">
            Product preview
          </Badge>
        </div>

        {/* App window */}
        <div className="grid grid-cols-12 overflow-hidden rounded-b-[12px] border-t border-white/[0.06] bg-[#080b17]">
          {/* Mini sidebar */}
          <div className="col-span-2 hidden flex-col border-r border-white/[0.06] bg-[#090c19] p-3 md:flex lg:p-4">
            <div className="flex items-center gap-2 px-1">
              <span className="flex size-6 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 text-white">
                <Sparkles className="size-3.5" aria-hidden />
              </span>
              <span className="hidden text-[13px] font-semibold tracking-tight text-white lg:block">
                Briefly AI
              </span>
            </div>
            <p className="mt-6 hidden px-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-600 lg:block">
              Project
            </p>
            <div className="mt-2 space-y-1">
              {PREVIEW_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className={
                      item.active
                        ? "flex items-center gap-2 rounded-lg bg-violet-500/[0.13] px-2 py-2 text-[11px] font-medium text-white ring-1 ring-inset ring-violet-400/20"
                        : "flex items-center gap-2 rounded-lg px-2 py-2 text-[11px] text-slate-500"
                    }
                  >
                    <Icon
                      className={item.active ? "size-3.5 shrink-0 text-violet-300" : "size-3.5 shrink-0"}
                      aria-hidden
                    />
                    <span className="hidden truncate lg:inline">{item.label}</span>
                    {item.count ? (
                      <span className="ml-auto hidden text-[10px] text-slate-600 lg:inline">
                        {item.count}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <div className="mt-auto hidden rounded-lg border border-white/[0.06] bg-white/[0.025] p-2.5 lg:block">
              <p className="text-[10px] font-medium text-slate-400">Evidence first</p>
              <p className="mt-1 text-[9px] leading-4 text-slate-600">
                Assumptions stay labelled until a client approves them.
              </p>
            </div>
          </div>

          {/* Main panel */}
          <div className="col-span-12 border-white/[0.06] p-4 sm:p-5 md:col-span-10 md:border-r lg:col-span-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-medium text-slate-500">
                  Projects <span className="mx-1 text-slate-700">/</span> Hearth &amp; Crumb
                </p>
                <h3 className="mt-1.5 truncate text-base font-semibold tracking-tight text-white sm:text-lg">
                  Hearth &amp; Crumb — Online Bakery
                </h3>
              </div>
              <Badge tone="violet">Ready for brief</Badge>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {[
                ["Requirements", "10", "5 approved"],
                ["Questions", "4 / 7", "resolved"],
                ["Open gaps", "6", "1 addressed"],
              ].map(([label, value, hint]) => (
                <div
                  key={label}
                  className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3"
                >
                  <p className="text-[10px] text-slate-500">{label}</p>
                  <p className="mt-1 text-lg font-semibold tracking-tight text-white">{value}</p>
                  <p className="text-[9px] text-slate-600">{hint}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                Extracted requirements
              </p>
              <span className="text-[10px] text-slate-600">Classification + approval</span>
            </div>

            <div className="mt-2.5 space-y-2">
              {PREVIEW_REQUIREMENTS.map((requirement) => (
                <div
                  key={requirement.code}
                  className="rounded-xl border border-white/[0.06] bg-white/[0.022] p-3 transition"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] text-violet-300/80">{requirement.code}</span>
                    <Badge tone={requirement.statusTone}>{requirement.status}</Badge>
                    <span className="text-[9px] text-slate-700">·</span>
                    <Badge tone={requirement.approvalTone}>{requirement.approval}</Badge>
                  </div>
                  <p className="mt-2 text-[12.5px] font-medium text-slate-100">{requirement.title}</p>
                  <p className="mt-1 line-clamp-1 text-[11px] leading-5 text-slate-500">
                    {requirement.description}
                  </p>
                  <div className="mt-2 flex items-start gap-1.5 text-[10px] leading-4 text-slate-500">
                    <Quote className="mt-0.5 size-2.5 shrink-0 text-slate-600" aria-hidden />
                    <span className="line-clamp-1">{requirement.evidence}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Side panel */}
          <div className="col-span-4 hidden flex-col gap-3 p-4 lg:flex">
            <div className="rounded-xl border border-white/[0.07] bg-[#0c0f1f] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                  Clarification question
                </p>
                <Badge tone="rose">High priority</Badge>
              </div>
              <p className="mt-3 text-[13px] font-medium leading-5 text-slate-100">
                How should customers pay for a cake order?
              </p>
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                Payment affects checkout, confirmation messages, refunds, and security scope.
              </p>
              <div className="mt-3.5 space-y-1.5">
                {ANSWER_OPTIONS.map((option, index) => (
                  <div
                    key={option}
                    className={
                      index === 0
                        ? "flex items-center gap-2 rounded-lg border border-violet-400/30 bg-violet-500/10 px-2.5 py-2 text-[10.5px] text-violet-100"
                        : "flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[10.5px] text-slate-400"
                    }
                  >
                    <span
                      className={
                        index === 0
                          ? "size-2 rounded-full border-[3px] border-violet-400 bg-white"
                          : "size-2 rounded-full border border-white/20"
                      }
                      aria-hidden
                    />
                    {option}
                  </div>
                ))}
              </div>
              <div className="mt-3.5 flex h-8 items-center justify-center rounded-lg bg-violet-500 text-[11px] font-semibold text-white">
                Submit answer
              </div>
              <p className="mt-2 text-center text-[9px] text-slate-600">
                Preview only — the real workspace is interactive.
              </p>
            </div>

            <div className="rounded-xl border border-violet-400/20 bg-violet-500/[0.06] p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-violet-300/80">
                Assumption guardrail
              </p>
              <p className="mt-2.5 text-[12px] font-medium leading-5 text-slate-100">
                Customer accounts and saved profiles
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <Badge tone="violet">Assumption</Badge>
                <Badge tone="amber">Not approved</Badge>
              </div>
              <p className="mt-3 text-[10.5px] leading-5 text-slate-400">
                Suggested by the AI. It stays labelled as an assumption until the client decides.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[10px] text-slate-500">
              <Logo compact markClassName="size-5 rounded-md" />
              Evidence in. Clarity out.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
