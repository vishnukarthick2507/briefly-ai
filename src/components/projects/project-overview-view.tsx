"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  Lightbulb,
  ListChecks,
  MessageCircleQuestion,
  Quote,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { ProjectMissing } from "@/components/projects/project-missing";
import { ProjectError } from "@/components/projects/project-error";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { isDemoMode } from "@/lib/config";
import { useProject } from "@/lib/hooks/use-project";
import { useProjects } from "@/lib/providers/project-provider";
import {
  AUDIT_STATUS_META,
  PRIORITY_META,
  PRIORITY_ORDER,
  QUESTION_STATUS_META,
  REQUIREMENT_STATUS_META,
} from "@/lib/status";
import { projectPath } from "@/lib/project-links";
import { cn, formatDate, formatDateTime, truncate } from "@/lib/utils";
import type { RequirementStatus } from "@/types";

const STATUS_ORDER: RequirementStatus[] = [
  "confirmed",
  "unclear",
  "assumption",
  "missing",
];

export function ProjectOverviewView() {
  const params = useParams<{ id: string }>();
  const { project, ready, error, reload } = useProject(params.id);
  const { analyzeProject } = useProjects();
  const { toast } = useToast();
  const [analyzing, setAnalyzing] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [responseDraft, setResponseDraft] = useState("");
  const [sendingResponse, setSendingResponse] = useState(false);

  if (!ready) return <PageSkeleton />;
  if (error) return <ProjectError error={error} onRetry={reload} />;
  if (!project) return <ProjectMissing />;

  const projectId = project.id;

  async function handleRetryAnalysis() {
    if (!project) return;
    setAnalyzing(true);
    try {
      await analyzeProject(project.id);
      await reload();
      toast({
        title: "Analysis completed",
        description: `${project.requirements.length} requirements and ${project.questions.length} questions are ready.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Analysis failed",
        description: error instanceof Error ? error.message : "Please try again in a moment.",
        variant: "error",
      });
    } finally {
      setAnalyzing(false);
    }
  }

  async function respondToClarification(cid: string) {
    if (!responseDraft.trim()) return;
    setSendingResponse(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/clarifications/${cid}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: responseDraft }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? "The response could not be saved.");
      }
      setResponseDraft("");
      setRespondingId(null);
      await reload();
      toast({ title: "Response sent", variant: "success" });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setSendingResponse(false);
    }
  }

  const needsAnalysis = project.status === "draft" && project.requirements.length === 0;
  const lastFailure = project.activity.find((event) => event.type === "analysis_failed");

  const base = projectPath(project.id);
  const active = project.requirements.filter(
    (requirement) => requirement.approvalStatus !== "rejected",
  );
  const approved = active.filter(
    (requirement) => requirement.approvalStatus === "approved",
  ).length;
  const pending = active.filter(
    (requirement) => requirement.approvalStatus === "pending",
  ).length;
  const rejected = project.requirements.filter(
    (requirement) => requirement.approvalStatus === "rejected",
  ).length;

  const openQuestions = project.questions.filter(
    (question) => question.status === "open",
  );
  const openHigh = openQuestions.filter((question) => question.priority === "high");
  const resolvedQuestions = project.questions.length - openQuestions.length;
  const openGaps = project.gaps.filter((gap) => gap.status === "open");
  const resolvedGaps = project.gaps.length - openGaps.length;
  const latestBrief = project.briefs[0];
  const auditMeta = latestBrief ? AUDIT_STATUS_META[latestBrief.auditStatus] : null;

  let nextStep: {
    title: string;
    description: string;
    href: string;
    cta: string;
  };
  if (openHigh.length > 0) {
    nextStep = {
      title: `Resolve ${openHigh.length} high-priority ${openHigh.length === 1 ? "question" : "questions"}`,
      description:
        "These decisions affect scope, cost, or security. Answering them first gives the review and brief a stronger base.",
      href: `${base}/questions`,
      cta: "Answer questions",
    };
  } else if (openQuestions.length > 0) {
    nextStep = {
      title: `Answer ${openQuestions.length} remaining ${openQuestions.length === 1 ? "question" : "questions"}`,
      description:
        "Clarify the open points so the brief does not carry avoidable gaps into delivery.",
      href: `${base}/questions`,
      cta: "Continue clarification",
    };
  } else if (pending > 0) {
    nextStep = {
      title: `Review ${pending} ${pending === 1 ? "requirement" : "requirements"} waiting for approval`,
      description:
        "Approval is a separate human decision. Confirm what is agreed and reject what is out of scope.",
      href: `${base}/review`,
      cta: "Open review",
    };
  } else if (!latestBrief) {
    nextStep = {
      title: "Generate the project brief",
      description:
        "Requirements are reviewed and no question is open. Generate a structured brief and run its evidence audit.",
      href: `${base}/brief`,
      cta: "Open project brief",
    };
  } else if (latestBrief.auditStatus !== "pass") {
    nextStep = {
      title: "Close the audit findings, then regenerate",
      description:
        "The latest brief is a draft. Review the flagged items, update the project, and generate a fresh version.",
      href: `${base}/brief`,
      cta: "Review the brief",
    };
  } else {
    nextStep = {
      title: "The brief is audited and ready for client sign-off",
      description:
        "Every active requirement is approved and no question is open. Download the PDF and share it for sign-off.",
      href: `${base}/brief`,
      cta: "Open the final brief",
    };
  }

  const statusCounts = STATUS_ORDER.map((status) => ({
    status,
    count: project.requirements.filter((requirement) => requirement.status === status).length,
  }));
  const maxStatusCount = Math.max(1, ...statusCounts.map((item) => item.count));

  const upcomingQuestions = [...project.questions]
    .filter((question) => question.status !== "answered" && question.status !== "resolved")
    .sort(
      (a, b) =>
        Number(b.status === "open") - Number(a.status === "open") ||
        PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
    )
    .slice(0, 4);

  const recentActivity = project.activity.slice(0, 4);

  const statCards = [
    {
      label: "Requirements",
      value: project.requirements.length,
      hint: `${approved} approved · ${pending} pending`,
      icon: ListChecks,
      iconClass: "border-sky-400/20 bg-sky-500/10 text-sky-200",
    },
    {
      label: "Clarification",
      value: `${resolvedQuestions}/${project.questions.length}`,
      hint: `${openQuestions.length} still open`,
      icon: MessageCircleQuestion,
      iconClass: "border-amber-400/20 bg-amber-500/10 text-amber-200",
    },
    {
      label: "Risks & gaps",
      value: openGaps.length,
      hint: `${resolvedGaps} addressed of ${project.gaps.length}`,
      icon: ShieldAlert,
      iconClass: "border-rose-400/20 bg-rose-500/10 text-rose-200",
    },
    {
      label: "Project brief",
      value: latestBrief ? `v${latestBrief.version}` : "—",
      hint: auditMeta ? auditMeta.label : "Not generated yet",
      icon: FileText,
      iconClass: "border-emerald-400/20 bg-emerald-500/10 text-emerald-200",
    },
  ];

  return (
    <div className="space-y-6">
      {needsAnalysis ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200/80">
              Analysis needs a retry
            </p>
            <h2 className="mt-1.5 text-base font-semibold text-white">
              The AI analysis did not finish for this draft.
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-300">
              The project is saved. Run the analysis again to extract requirements, risks and
              clarification questions. A retry never duplicates existing results.
            </p>
            {lastFailure ? (
              <p className="mt-1.5 max-w-2xl text-xs leading-5 text-amber-100/70">
                Last failure: {lastFailure.detail}
              </p>
            ) : null}
          </div>
          <Button
            loading={analyzing}
            disabled={analyzing || isDemoMode}
            onClick={() => {
              void handleRetryAnalysis();
            }}
            leftIcon={analyzing ? undefined : <Sparkles className="size-4" aria-hidden />}
            className="shrink-0 justify-center"
          >
            {analyzing ? "Analyzing…" : isDemoMode ? "Needs Gemini service" : "Run AI analysis"}
          </Button>
        </section>
      ) : null}

      {/* Next step */}
      <section className="relative overflow-hidden rounded-2xl border border-violet-400/20 bg-gradient-to-br from-violet-500/[0.12] via-[#0e1124] to-[#0b0e1c] p-5 sm:p-6">
        <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-20" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/15 text-violet-200">
              <Lightbulb className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-300/80">
                Next best step
              </p>
              <h2 className="mt-1.5 text-pretty text-lg font-semibold tracking-tight text-white sm:text-xl">
                {nextStep.title}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-400">
                {nextStep.description}
              </p>
            </div>
          </div>
          <Link
            href={nextStep.href}
            className={buttonStyles("primary", "md", "w-full shrink-0 justify-center sm:w-auto")}
          >
            {nextStep.cta}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>

      {/* Stats */}
      <section aria-label="Project statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-400">{stat.label}</p>
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-lg border",
                    stat.iconClass,
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight text-white">{stat.value}</p>
              <p className="mt-1.5 text-[11px] leading-5 text-slate-500">{stat.hint}</p>
            </Card>
          );
        })}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          {/* Evidence snapshot */}
          <Card className="p-5 sm:p-6">
            <SectionHeader
              eyebrow="Classification snapshot"
              title="What the evidence supports so far"
              description="Classification describes how well an item is known. Approval is tracked separately."
              action={
                <Link
                  href={`${base}/requirements`}
                  className={buttonStyles("secondary", "sm")}
                >
                  View requirements
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              }
            />

            <div className="mt-6 space-y-4">
              {statusCounts.map(({ status, count }) => {
                const meta = REQUIREMENT_STATUS_META[status];
                const width = count === 0 ? 0 : Math.max(6, Math.round((count / maxStatusCount) * 100));
                return (
                  <div key={status}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="flex items-center gap-2 font-medium text-slate-200">
                        <span className={cn("size-1.5 rounded-full", meta.bar)} aria-hidden />
                        {meta.label}
                        <span className="hidden font-normal text-slate-500 sm:inline">
                          — {meta.description}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400">{count}</span>
                    </div>
                    <Progress
                      value={width}
                      className="mt-2"
                      barClassName={meta.bar}
                      label={`${meta.label} requirements`}
                    />
                  </div>
                );
              })}
            </div>

            <div className="mt-6 grid gap-3 border-t border-white/[0.06] pt-5 sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.022] px-3.5 py-3">
                <span className="flex items-center gap-2 text-xs text-slate-400">
                  <CheckCircle2 className="size-3.5 text-emerald-300" aria-hidden />
                  Approved
                </span>
                <span className="text-sm font-semibold text-slate-100">{approved}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.022] px-3.5 py-3">
                <span className="flex items-center gap-2 text-xs text-slate-400">
                  <Clock3 className="size-3.5 text-amber-300" aria-hidden />
                  Pending review
                </span>
                <span className="text-sm font-semibold text-slate-100">{pending}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.022] px-3.5 py-3">
                <span className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="size-1.5 rounded-full bg-rose-400" aria-hidden />
                  Rejected
                </span>
                <span className="text-sm font-semibold text-slate-100">{rejected}</span>
              </div>
            </div>
          </Card>

          {/* Questions */}
          <Card className="p-5 sm:p-6">
            <SectionHeader
              eyebrow="Clarification"
              title="Questions that still need a decision"
              description={`${resolvedQuestions} of ${project.questions.length} questions are resolved.`}
              action={
                <>
                  <Link href={`${base}/questions`} className={buttonStyles("secondary", "sm")}>
                    All questions
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                  <Link
                    href={`${base}/conversation`}
                    className={buttonStyles("secondary", "sm", "ml-2")}
                  >
                    Conversation
                    <MessageCircleQuestion className="size-3" aria-hidden />
                  </Link>
                </>
              }
            />

            {upcomingQuestions.length > 0 ? (
              <div className="mt-5 divide-y divide-white/[0.06]">
                {upcomingQuestions.map((question) => {
                  const priority = PRIORITY_META[question.priority];
                  const status = QUESTION_STATUS_META[question.status];
                  return (
                    <Link
                      key={question.id}
                      href={`${base}/questions`}
                      className="group -mx-2 flex items-start gap-3 rounded-xl px-2 py-3.5 transition first:pt-0 hover:bg-white/[0.025]"
                    >
                      <span
                        className={cn(
                          "mt-1.5 size-1.5 shrink-0 rounded-full",
                          question.priority === "high"
                            ? "bg-rose-400"
                            : question.priority === "medium"
                              ? "bg-amber-400"
                              : "bg-slate-500",
                        )}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={priority.tone}>{priority.label} priority</Badge>
                          <Badge tone={status.tone}>{status.label}</Badge>
                        </div>
                        <p className="mt-2 text-[13.5px] font-medium leading-5 text-slate-100">
                          {question.question}
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                          {question.reason}
                        </p>
                      </div>
                      <ArrowRight
                        className="mt-1 size-3.5 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-violet-200"
                        aria-hidden
                      />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-400/15 bg-emerald-500/[0.06] px-4 py-3.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden />
                <div>
                  <p className="text-[13px] font-medium text-emerald-100">
                    No open questions remain
                  </p>
                  <p className="mt-1 text-xs leading-5 text-emerald-100/65">
                    Every clarification question has an answer, was skipped, or was marked undecided.
                  </p>
                </div>
              </div>
            )}
          </Card>

          {/* Brief status */}
          <Card className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex gap-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-500/10 text-emerald-200">
                  <FileText className="size-[18px]" aria-hidden />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-white">
                    {latestBrief
                      ? `Project brief · Version ${latestBrief.version}`
                      : "Project brief not generated yet"}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {latestBrief && auditMeta ? (
                      <>
                        <Badge tone={auditMeta.tone} dot>
                          {auditMeta.label}
                        </Badge>
                        <span className="text-[11px] text-slate-500">
                          Generated {formatDate(latestBrief.createdAt)}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs text-slate-500">
                        Generate a draft once the scope is clear enough to review.
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <Link
                href={`${base}/brief`}
                className={buttonStyles("secondary", "sm", "justify-center")}
              >
                {latestBrief ? "Open brief" : "Generate brief"}
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>

            {latestBrief ? (
              <div className="mt-5 rounded-xl border border-white/[0.06] bg-white/[0.022] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  Audit notes
                </p>
                <ul className="mt-3 space-y-2">
                  {latestBrief.audit.recommendations.slice(0, 3).map((recommendation) => (
                    <li
                      key={recommendation}
                      className="flex items-start gap-2.5 text-xs leading-5 text-slate-300"
                    >
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-violet-400" aria-hidden />
                      {recommendation}
                    </li>
                  ))}
                </ul>
                <p className="mt-3.5 flex items-start gap-2 border-t border-white/[0.06] pt-3 text-[11px] leading-5 text-slate-500">
                  <Sparkles className="mt-0.5 size-3 shrink-0 text-violet-300/80" aria-hidden />
                  A generated brief is a draft until the client signs off. The audit never changes
                  classification or approval on its own.
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm leading-6 text-slate-400">
                The brief will collect your overview, scope, requirements, constraints, risks,
                assumptions, acceptance criteria, and unresolved questions into one document.
              </p>
            )}
          </Card>
        </div>

        <aside className="min-w-0 space-y-5">
          {/* Project details */}
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-white">Project details</h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Industry</dt>
                <dd className="text-right font-medium text-slate-200">{project.industry}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Assigned team</dt>
                <dd className="text-right font-medium text-emerald-300">
                  {project.assignedDeveloperName ?? "Not assigned yet"}
                </dd>
              </div>
              {project.submittedAt ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <CalendarDays className="size-3.5" aria-hidden />
                    Submitted
                  </dt>
                  <dd className="text-right font-medium text-slate-200">
                    {formatDate(project.submittedAt)}
                  </dd>
                </div>
              ) : null}
              {project.assignedAt ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <CheckCircle2 className="size-3.5 text-emerald-400" aria-hidden />
                    Assigned
                  </dt>
                  <dd className="text-right font-medium text-slate-200">
                    {formatDate(project.assignedAt)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <CalendarDays className="size-3.5" aria-hidden />
                  Created
                </dt>
                <dd className="text-right font-medium text-slate-200">
                  {formatDate(project.createdAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <Clock3 className="size-3.5" aria-hidden />
                  Last updated
                </dt>
                <dd className="text-right font-medium text-slate-200">
                  {formatDate(project.updatedAt)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 rounded-xl border border-white/[0.06] bg-white/[0.025] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                <Quote className="size-3.5 text-violet-300/80" aria-hidden />
                Initial idea
              </div>
              <p className="mt-3 text-[13px] leading-6 text-slate-300">
                “{truncate(project.initialIdea, 420)}”
              </p>
              <p className="mt-3 text-[11px] text-slate-600">Source: project intake</p>
            </div>
          </Card>

          {/* Developer clarification requests */}
          {(project.clarifications ?? []).length > 0 ? (
            <Card className="p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">Clarification requests</h2>
              <ul className="space-y-3">
                {(project.clarifications ?? []).map((c) => (
                  <li key={c.id} className="rounded-xl border border-white/[0.06] bg-white/[0.022] p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-100">{c.subject}</span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-slate-300">{c.status}</span>
                    </div>
                    <p className="mt-1.5 text-slate-300 whitespace-pre-wrap">{c.message}</p>
                    {c.responses?.length ? (
                      <ul className="mt-2 space-y-1 border-l border-white/10 pl-3">
                        {c.responses.map((r) => (
                          <li key={r.id} className="text-slate-400">
                            <span className="text-slate-200">{r.respondedByName ?? "You"}:</span> {r.message}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {c.status === "open" ? (
                      <div className="mt-2 space-y-2">
                        {respondingId === c.id ? (
                          <>
                            <textarea
                              value={responseDraft}
                              onChange={(e) => setResponseDraft(e.target.value)}
                              rows={3}
                              placeholder="Your response"
                              className="w-full rounded-lg border border-white/10 bg-transparent p-2 text-slate-100"
                            />
                            <div className="flex gap-2">
                              <button
                                onClick={() => void respondToClarification(c.id)}
                                disabled={sendingResponse || !responseDraft.trim()}
                                className="rounded-lg bg-violet-600 px-3 py-1.5 text-white disabled:opacity-50"
                              >
                                {sendingResponse ? "Sending…" : "Send response"}
                              </button>
                              <button
                                onClick={() => {
                                  setRespondingId(null);
                                  setResponseDraft("");
                                }}
                                className="rounded-lg border border-white/10 px-3 py-1.5 text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          </>
                        ) : (
                          <button
                            onClick={() => setRespondingId(c.id)}
                            className="text-xs text-violet-300 hover:underline"
                          >
                            Respond
                          </button>
                        )}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {/* Recent activity */}
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">Recent activity</h2>
              <Link
                href={`${base}/activity`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-300/85 transition hover:text-violet-200"
              >
                View all
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            </div>

            <div className="mt-4 space-y-4">
              {recentActivity.map((event, index) => (
                <div key={event.id} className="relative flex gap-3">
                  {index < recentActivity.length - 1 ? (
                    <span
                      className="absolute left-[5px] top-4 h-[calc(100%+8px)] w-px bg-white/[0.07]"
                      aria-hidden
                    />
                  ) : null}
                  <span className="relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-[#0d1020] bg-violet-400" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium leading-5 text-slate-200">
                      {event.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-slate-500">
                      {event.detail}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-600">
                      {formatDateTime(event.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <BadgeCheck className="size-4 text-violet-300" aria-hidden />
              Want a full review?
            </div>
            <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
              {pending} active {pending === 1 ? "requirement is" : "requirements are"} still
              waiting for a review decision.
            </p>
            <Link
              href={`${base}/review`}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 transition hover:text-violet-200"
            >
              Open requirement review
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
