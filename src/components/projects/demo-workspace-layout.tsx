"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  FileText,
  History,
  LayoutGrid,
  ListChecks,
  MessageCircleQuestion,
  ShieldAlert,
} from "lucide-react";
import { ProjectActions } from "@/components/projects/project-actions";
import { ProjectMissing } from "@/components/projects/project-missing";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { WorkspaceSkeleton } from "@/components/ui/skeleton";
import { useProjects } from "@/lib/providers/project-provider";
import { PROJECT_STATUS_META } from "@/lib/status";
import {
  averagePercent,
  cn,
  formatDate,
  percent,
  pluralize,
} from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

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
  { label: "Conversation", segment: "conversation", icon: MessageCircleQuestion },
];

export function DemoWorkspaceLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const { projects, ready } = useProjects();
  const id = "demo";

  // Keep the child route in the render tree while local data resolves. Hiding
  // it avoids duplicate loading or missing-project screens and lets Next.js
  // validate the child segment for instant navigation.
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

  const project = projects.find((item) => item.id === id);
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

  const base = `/demo`;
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
  const resolvedQuestions = project.questions.length - openQuestions;
  const openGaps = project.gaps.filter((gap) => gap.status === "open").length;
  const latestBrief = project.briefs[0];

  const overallProgress = averagePercent([
    percent(approvedActive.length, active.length),
    percent(resolvedQuestions, project.questions.length),
    latestBrief ? 100 : 0,
  ]);

  const tabCounts: Record<string, number | undefined> = {
    requirements: project.requirements.length,
    questions: openQuestions > 0 ? openQuestions : undefined,
    risks: openGaps > 0 ? openGaps : undefined,
    review: pendingApprovals > 0 ? pendingApprovals : undefined,
  };

  return (
    <div>
      <div className="print-hidden">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/[0.08] px-4 py-2 text-xs font-medium text-amber-200">
          <span>PUBLIC DEMO – READ ONLY</span>
          <Link href="/projects/new" className="text-amber-100 underline hover:text-white">
            Start your own project
          </Link>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg py-1 text-[13px] font-medium text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to Home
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
            </div>
            <p className="mt-2.5 max-w-3xl text-sm leading-6 text-slate-400">
              {project.description}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
              <span>{project.industry}</span>
              <span className="hidden size-1 rounded-full bg-slate-700 sm:block" aria-hidden />
              <span>Created {formatDate(project.createdAt)}</span>
              <span className="hidden size-1 rounded-full bg-slate-700 sm:block" aria-hidden />
              <span>Updated {formatDate(project.updatedAt)}</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
            {section !== "review" ? (
              <Link
                href={`${base}/review`}
                className={buttonStyles("secondary", "md", "justify-center")}
              >
                <BadgeCheck className="size-4 text-violet-300" aria-hidden />
                Review requirements
              </Link>
            ) : null}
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

          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-white/[0.07] bg-white/[0.022] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-300">Workspace progress</p>
            <p className="text-xs font-semibold text-white">{overallProgress}%</p>
          </div>
          <Progress value={overallProgress} className="mt-2.5" label="Workspace progress" />
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
              {approvedActive.length} of {active.length} active requirements approved
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-sky-400" aria-hidden />
              {resolvedQuestions} of {project.questions.length} questions resolved
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  latestBrief ? "bg-violet-400" : "bg-slate-600",
                )}
                aria-hidden
              />
              {latestBrief
                ? `Brief v${latestBrief.version} generated`
                : "No brief generated yet"}
            </span>
          </div>
        </div>

        <nav
          aria-label="Project workspace"
          className="-mx-1 mt-7 flex gap-0.5 overflow-x-auto border-b border-white/[0.07] px-1"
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
