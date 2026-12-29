"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Clock3,
  FileText,
  History,
  LayoutGrid,
  ListChecks,
  MessageCircleQuestion,
  MessageSquare,
  ShieldAlert,
  Users,
} from "lucide-react";
import { ProjectActions } from "@/components/projects/project-actions";
import { ProjectError } from "@/components/projects/project-error";
import { ProjectMissing } from "@/components/projects/project-missing";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { WorkspaceSkeleton } from "@/components/ui/skeleton";
import { useProject } from "@/lib/hooks/use-project";
import { PROJECT_STATUS_META } from "@/lib/status";
import { cn, formatDate, pluralize } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { ProjectStatus } from "@/types";

interface TabDefinition {
  label: string;
  segment: string;
  icon: LucideIcon;
}

const TABS: TabDefinition[] = [
  { label: "Overview", segment: "", icon: LayoutGrid },
  { label: "Requirements", segment: "requirements", icon: ListChecks },
  { label: "Questions", segment: "questions", icon: MessageCircleQuestion },
  { label: "Risks & Gaps", segment: "risks", icon: ShieldAlert },
  { label: "Review", segment: "review", icon: BadgeCheck },
  { label: "Project Brief", segment: "brief", icon: FileText },
  { label: "Activity", segment: "activity", icon: History },
  { label: "Conversation", segment: "conversation", icon: MessageSquare },
];

const MILESTONE_ORDER = [
  "created",
  "analyzed",
  "brief",
  "submitted",
  "accepted",
  "in_development",
  "completed",
] as const;

function resolveMilestoneIndex(status: ProjectStatus, hasReqs: boolean, hasBrief: boolean): number {
  if (status === "completed" || status === "archived") return 6;
  if (status === "in_development") return 5;
  if (status === "accepted") return 4;
  if (status === "submitted_for_review" || status === "developer_clarification_required" || status === "rejected") return 3;
  if (hasBrief || status === "ready_for_submission") return 2;
  if (hasReqs || status === "clarification_required" || status === "awaiting_client_review") return 1;
  return 0;
}

export function ProjectWorkspaceLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const id = params.id;
  const { project, ready, error, reload } = useProject(id);

  // Keep project status, team assignment, and clarification requests fresh automatically.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void reload();
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [reload]);

  if (!ready) {
    return (
      <div>
        <WorkspaceSkeleton />
        <div className="hidden" aria-hidden="true">
          {children}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <ProjectError error={error} onRetry={reload} />
        <div className="hidden" aria-hidden="true">
          {children}
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div>
        <ProjectMissing />
        <div className="hidden" aria-hidden="true">
          {children}
        </div>
      </div>
    );
  }

  const base = `/projects/${id}`;
  const pathParts = pathname.split("/").filter(Boolean);
  const section = pathParts[2] ?? "";
  const statusMeta = PROJECT_STATUS_META[project.status];

  const active = project.requirements.filter(
    (requirement) => requirement.approvalStatus !== "rejected",
  );
  const approvedActive = active.filter(
    (requirement) => requirement.approvalStatus === "approved",
  );
  const pendingApprovals = active.filter(
    (requirement) => requirement.approvalStatus === "pending",
  ).length;
  const openQuestions = project.questions.filter(
    (question) => question.status === "open",
  ).length;
  const openClarifications = (project.clarifications ?? []).filter(
    (c) => c.status === "open",
  ).length;
  const openGaps = project.gaps.filter((gap) => gap.status === "open").length;
  const latestBrief = project.briefs[0];

  const currentMilestone = resolveMilestoneIndex(
    project.status,
    project.requirements.length > 0,
    Boolean(latestBrief),
  );

  const milestones: Array<{ key: (typeof MILESTONE_ORDER)[number]; label: string }> = [
    { key: "created", label: "Created" },
    { key: "analyzed", label: "Analyzed" },
    { key: "brief", label: "Brief Ready" },
    { key: "submitted", label: project.status === "rejected" ? "Rejected" : "Submitted" },
    { key: "accepted", label: "Accepted" },
    { key: "in_development", label: "In Dev" },
    { key: "completed", label: "Completed" },
  ];

  const tabCounts: Record<string, number | undefined> = {
    "": openClarifications > 0 ? openClarifications : undefined,
    requirements: project.requirements.length,
    questions: openQuestions > 0 ? openQuestions : undefined,
    risks: openGaps > 0 ? openGaps : undefined,
    review: pendingApprovals > 0 ? pendingApprovals : undefined,
  };

  return (
    <div>
      <div className="print-hidden">
        <Link
          href="/dashboard#projects"
          className="inline-flex items-center gap-1.5 rounded-lg py-1 text-[13px] font-medium text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          All projects
        </Link>

        <div className="mt-4 flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-pretty text-2xl font-semibold tracking-[-0.03em] text-white sm:text-[2rem] sm:leading-tight">
                {project.title}
              </h1>
              <Badge tone={statusMeta.tone} dot size="md">
                {statusMeta.label}
              </Badge>
              {project.assignedDeveloperName ? (
                <Badge tone="green" dot size="md">
                  <Users className="size-3.5" aria-hidden />
                  {project.assignedDeveloperName}
                </Badge>
              ) : null}
            </div>
            <p className="mt-2.5 max-w-3xl text-sm leading-6 text-slate-400">
              {project.description}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
              <span>{project.industry}</span>
              <span className="hidden size-1 rounded-full bg-slate-700 sm:block" aria-hidden />
              <span>Created {formatDate(project.createdAt)}</span>
              {project.submittedAt ? (
                <>
                  <span className="hidden size-1 rounded-full bg-slate-700 sm:block" aria-hidden />
                  <span>Submitted {formatDate(project.submittedAt)}</span>
                </>
              ) : null}
              {project.assignedAt ? (
                <>
                  <span className="hidden size-1 rounded-full bg-slate-700 sm:block" aria-hidden />
                  <span>Assigned {formatDate(project.assignedAt)}</span>
                </>
              ) : null}
              <span className="hidden size-1 rounded-full bg-slate-700 sm:block" aria-hidden />
              <span>Updated {formatDate(project.updatedAt)}</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
            <Link
              href={`${base}/conversation`}
              className={buttonStyles("secondary", "md", "justify-center")}
            >
              <MessageSquare className="size-4 text-violet-300" aria-hidden />
              Conversation
            </Link>
            <Link
              href={`${base}/brief`}
              className={buttonStyles(
                section === "brief" ? "secondary" : "primary",
                "md",
                "justify-center",
              )}
            >
              <FileText className="size-4" aria-hidden />
              {latestBrief ? `View brief v${latestBrief.version}` : "Project brief"}
            </Link>
            <ProjectActions
              projectId={project.id}
              title={project.title}
              description={project.description}
            />
          </div>
        </div>

        {/* Pending clarification alert banner */}
        {openClarifications > 0 ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4">
            <div className="flex items-center gap-2.5 text-sm text-amber-100">
              <AlertTriangle className="size-4 shrink-0 text-amber-300" aria-hidden />
              <span>
                Action required: {openClarifications} clarification{" "}
                {openClarifications === 1 ? "request is" : "requests are"} waiting for your response.
              </span>
            </div>
            <Link
              href={base}
              className="rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/30"
            >
              View &amp; respond
            </Link>
          </div>
        ) : null}

        {/* Real database-backed status & milestone tracker (no artificial percentages) */}
        <div className="mt-6 rounded-2xl border border-white/[0.07] bg-white/[0.022] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <Clock3 className="size-3.5 text-violet-300" aria-hidden />
              Live project status &amp; handover timeline
            </div>
            <span className="text-[11px] text-slate-400">
              {project.assignedDeveloperName
                ? `Assigned team: ${project.assignedDeveloperName}`
                : project.assignedDeveloperId
                  ? "Developer team assigned"
                  : "No developer team assigned yet"}
            </span>
          </div>

          <ol className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7">
            {milestones.map((step, index) => {
              const isRejected = project.status === "rejected" && step.key === "submitted";
              const completed = index < currentMilestone && !isRejected;
              const current = index === currentMilestone;
              return (
                <li
                  key={step.key}
                  className={cn(
                    "flex flex-col items-center rounded-xl border px-2 py-2.5 text-center transition",
                    isRejected
                      ? "border-rose-400/35 bg-rose-500/15 text-rose-100"
                      : current
                        ? "border-violet-400/40 bg-violet-500/15 text-white"
                        : completed
                          ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200"
                          : "border-white/[0.06] bg-white/[0.015] text-slate-500",
                  )}
                >
                  <CheckCircle2
                    className={cn(
                      "size-3.5",
                      isRejected
                        ? "text-rose-300"
                        : current
                          ? "text-violet-300"
                          : completed
                            ? "text-emerald-300"
                            : "text-slate-600",
                    )}
                    aria-hidden
                  />
                  <span className="mt-1.5 text-[10px] font-semibold leading-tight">
                    {step.label}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/[0.05] pt-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
              {approvedActive.length} of {active.length} active requirements approved
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-sky-400" aria-hidden />
              {project.questions.length - openQuestions} of {project.questions.length} questions resolved
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className={cn("size-1.5 rounded-full", latestBrief ? "bg-violet-400" : "bg-slate-600")}
                aria-hidden
              />
              {latestBrief ? `Brief v${latestBrief.version} saved` : "No brief generated yet"}
            </span>
          </div>
        </div>

        <nav
          aria-label="Project workspace"
          className="mt-7 flex gap-0.5 overflow-x-auto border-b border-white/[0.07] px-1"
        >
          {TABS.map((tab) => {
            const href = tab.segment ? `${base}/${tab.segment}` : base;
            const activeTab = section === tab.segment;
            const Icon = tab.icon;
            const count = tabCounts[tab.segment];
            return (
              <Link
                key={tab.label}
                href={href}
                aria-current={activeTab ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-[13px] font-medium transition",
                  activeTab
                    ? "border-violet-400 text-white"
                    : "border-transparent text-slate-400 hover:bg-white/[0.025] hover:text-slate-100",
                )}
              >
                <Icon
                  className={cn("size-4", activeTab ? "text-violet-300" : "text-slate-500")}
                  aria-hidden
                />
                {tab.label}
                {typeof count === "number" ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none",
                      activeTab
                        ? "bg-violet-500/20 text-violet-100"
                        : "bg-white/[0.06] text-slate-400",
                    )}
                  >
                    {count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <p className="sr-only">
          {pluralize(project.requirements.length, "requirement")} ·{" "}
          {pluralize(project.questions.length, "question")} ·{" "}
          {pluralize(project.gaps.length, "gap or risk item")}
        </p>
      </div>

      <div className="pt-6">{children}</div>
    </div>
  );
}
