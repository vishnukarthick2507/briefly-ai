"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  FolderKanban,
  FolderPlus,
  ListChecks,
  MessageCircleQuestion,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/form-controls";
import { Progress } from "@/components/ui/progress";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { isDemoMode } from "@/lib/config";
import { useProjects } from "@/lib/providers/project-provider";
import { useAuthUser } from "@/lib/providers/use-auth-user";
import {
  AUDIT_STATUS_META,
  PRIORITY_META,
  PRIORITY_ORDER,
  PROJECT_STATUS_META,
} from "@/lib/status";
import {
  averagePercent,
  cn,
  firstName,
  formatDate,
  percent,
} from "@/lib/utils";
import type { Project, ProjectStatus } from "@/types";

type StatusFilter = "all" | ProjectStatus;

const FILTER_ORDER: ProjectStatus[] = [
  "clarification_required",
  "awaiting_client_review",
  "completed",
  "analyzing",
  "draft",
];

function ProjectCard({ project }: { project: Project }) {
  const meta = PROJECT_STATUS_META[project.status];
  const totalRequirements = project.requirements.length;
  const openQuestions = project.questions.filter((question) => question.status === "open").length;
  const resolvedQuestions = project.questions.length - openQuestions;
  const active = project.requirements.filter(
    (requirement) => requirement.approvalStatus !== "rejected",
  );
  const approved = active.filter(
    (requirement) => requirement.approvalStatus === "approved",
  ).length;
  const latestBrief = project.briefs[0];
  const progress = averagePercent([
    percent(approved, active.length),
    percent(resolvedQuestions, project.questions.length),
    latestBrief ? 100 : 0,
  ]);

  return (
    <Link
      href={`/projects/${project.id}`}
      className="group relative flex flex-col rounded-2xl border border-white/[0.07] bg-[#0d1020] p-5 shadow-[0_18px_50px_-35px_rgba(0,0,0,0.9)] transition duration-300 hover:-translate-y-0.5 hover:border-violet-400/25 hover:bg-[#101327] hover:shadow-[0_24px_60px_-34px_rgba(139,92,246,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-slate-300 transition group-hover:border-violet-400/25 group-hover:bg-violet-500/10 group-hover:text-violet-200">
          <FolderKanban className="size-[18px]" aria-hidden />
        </span>
        <Badge tone={meta.tone} dot>
          {meta.label}
        </Badge>
      </div>

      <h3 className="mt-4 line-clamp-2 text-[17px] font-semibold leading-6 tracking-tight text-white">
        {project.title}
      </h3>
      <p className="mt-2 line-clamp-2 min-h-10 text-[13px] leading-5 text-slate-400">
        {project.description}
      </p>

      <div className="mt-5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500">Workspace progress</span>
          <span className="font-medium text-slate-300">{progress}%</span>
        </div>
        <Progress value={progress} className="mt-2" label={`${project.title} progress`} />
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.022] px-3 py-2.5">
          <p className="text-[10px] text-slate-500">Requirements</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-100">{totalRequirements}</p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.022] px-3 py-2.5">
          <p className="text-[10px] text-slate-500">Open questions</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-100">{openQuestions}</p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.022] px-3 py-2.5">
          <p className="text-[10px] text-slate-500">Latest brief</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-100">
            {latestBrief ? `v${latestBrief.version}` : "—"}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
        <div className="min-w-0">
          <p className="truncate text-[11px] text-slate-500">{project.industry}</p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Updated {formatDate(project.updatedAt)}
          </p>
        </div>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] text-slate-400 transition group-hover:border-violet-400/30 group-hover:bg-violet-500/10 group-hover:text-violet-200">
          <ArrowUpRight className="size-4" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

export function DashboardView() {
  const user = useAuthUser();
  const demo = isDemoMode;
  const { toast } = useToast();
  const { projects, ready, restoreDemoProjects } = useProjects();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [restoring, setRestoring] = useState(false);

  async function handleRestore() {
    setRestoring(true);
    try {
      await restoreDemoProjects();
      toast({
        title: "Demo projects restored",
        description: "Three sample projects are back in this browser workspace.",
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Could not restore the demo projects",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setRestoring(false);
    }
  }

  if (!ready) return <DashboardSkeleton />;

  const greetingName = user ? firstName(user.name) : "there";

  if (projects.length === 0) {
    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-violet-400/15 bg-[#0c0d20] p-6 sm:p-8 lg:p-10">
          <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-25" />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-40 size-[28rem] rounded-full bg-violet-600/20 blur-[100px]"
          />
          <div className="relative max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-300/80">
              Your workspace
            </p>
            <h1 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">
              Welcome, {greetingName}. Start with a client idea.
            </h1>
            <p className="mt-4 text-[15px] leading-7 text-slate-400">
              Paste the idea in the client’s own words. Briefly AI will extract
              requirements, surface gaps, and prepare questions — while keeping every
              decision tied to evidence.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link href="/projects/new" className={buttonStyles("primary", "lg")}>
                <Plus className="size-4" aria-hidden />
                Create New Project
              </Link>
              {demo ? (
                <Button
                  variant="secondary"
                  size="lg"
                  loading={restoring}
                  onClick={() => {
                    void handleRestore();
                  }}
                  leftIcon={restoring ? undefined : <RotateCcw className="size-4" aria-hidden />}
                >
                  Load demo projects
                </Button>
              ) : null}
            </div>
          </div>
        </section>

        <EmptyState
          icon={FolderPlus}
          title="No projects yet"
          description={
            demo
              ? "Create your first project to capture an idea. You can also load the three sample projects to explore a complete review and brief workflow."
              : "Create your first project to capture an idea and turn it into a traceable brief."
          }
          action={
            <Link href="/projects/new" className={buttonStyles("primary", "md")}>
              <Plus className="size-4" aria-hidden />
              Start your first project
            </Link>
          }
          secondaryAction={
            demo ? (
              <Button
                variant="secondary"
                loading={restoring}
                onClick={() => {
                  void handleRestore();
                }}
              >
                Load demo projects
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const sorted = [...projects].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const totalRequirements = projects.reduce(
    (sum, project) => sum + project.requirements.length,
    0,
  );
  const confirmedRequirements = projects.reduce(
    (sum, project) =>
      sum +
      project.requirements.filter((requirement) => requirement.status === "confirmed").length,
    0,
  );
  const openQuestions = projects.reduce(
    (sum, project) =>
      sum + project.questions.filter((question) => question.status === "open").length,
    0,
  );
  const briefProjects = projects.filter((project) => project.briefs.length > 0).length;
  const passedBriefs = projects.filter(
    (project) => project.briefs[0]?.auditStatus === "pass",
  ).length;

  const filters: Array<{ value: StatusFilter; label: string; count: number }> = [
    { value: "all", label: "All", count: projects.length },
    ...FILTER_ORDER.filter((status) => projects.some((project) => project.status === status)).map(
      (status) => ({
        value: status as StatusFilter,
        label: PROJECT_STATUS_META[status].label,
        count: projects.filter((project) => project.status === status).length,
      }),
    ),
  ];

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = sorted.filter((project) => {
    const matchesStatus = statusFilter === "all" || project.status === statusFilter;
    const matchesQuery =
      normalizedQuery.length === 0 ||
      [project.title, project.description, project.industry].some((value) =>
        value.toLowerCase().includes(normalizedQuery),
      );
    return matchesStatus && matchesQuery;
  });

  const latestBriefs = projects
    .filter((project) => project.briefs[0])
    .map((project) => ({ project, brief: project.briefs[0] }))
    .sort(
      (a, b) =>
        new Date(b.brief.createdAt).getTime() - new Date(a.brief.createdAt).getTime(),
    );

  const upNext = projects
    .flatMap((project) =>
      project.questions
        .filter((question) => question.status === "open")
        .map((question) => ({ project, question })),
    )
    .sort(
      (a, b) =>
        PRIORITY_ORDER[a.question.priority] - PRIORITY_ORDER[b.question.priority],
    )
    .slice(0, 3);

  const stats = [
    {
      label: "Active projects",
      value: projects.length,
      hint: `${projects.filter((project) => project.status === "completed").length} completed`,
      icon: FolderKanban,
      iconClass: "border-violet-400/20 bg-violet-500/10 text-violet-200",
    },
    {
      label: "Requirements captured",
      value: totalRequirements,
      hint: `${confirmedRequirements} classified as confirmed`,
      icon: ListChecks,
      iconClass: "border-sky-400/20 bg-sky-500/10 text-sky-200",
    },
    {
      label: "Questions awaiting answers",
      value: openQuestions,
      hint: openQuestions === 0 ? "All client questions are resolved" : "Open client decisions across projects",
      icon: MessageCircleQuestion,
      iconClass: "border-amber-400/20 bg-amber-500/10 text-amber-200",
    },
    {
      label: "Briefs generated",
      value: briefProjects,
      hint: `${passedBriefs} passed the audit`,
      icon: FileText,
      iconClass: "border-emerald-400/20 bg-emerald-500/10 text-emerald-200",
    },
  ];

  return (
    <div className="space-y-7">
      {/* Welcome panel */}
      <section className="relative overflow-hidden rounded-3xl border border-violet-400/15 bg-[#0c0d20] p-6 sm:p-8">
        <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-25" />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-44 size-[30rem] rounded-full bg-violet-600/20 blur-[100px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-40 left-1/3 size-[22rem] rounded-full bg-indigo-600/10 blur-[90px]"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-300/80">
              <Sparkles className="size-3.5" aria-hidden />
              Workspace overview
            </div>
            <h1 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">
              Welcome back, {greetingName}.
            </h1>
            <p className="mt-3 text-[15px] leading-7 text-slate-400">
              You have {projects.length} active {projects.length === 1 ? "project" : "projects"} in
              {demo ? "this demo workspace" : "your workspace"}. {openQuestions > 0
                ? `${openQuestions} ${openQuestions === 1 ? "question is" : "questions are"} waiting for a client decision.`
                : "Every client question is resolved."}
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
            <Link href="/projects/new" className={buttonStyles("primary", "lg")}>
              <Plus className="size-4" aria-hidden />
              Create New Project
            </Link>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section aria-label="Workspace statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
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

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Recent projects */}
        <section id="projects" className="min-w-0 scroll-mt-24">
          <SectionHeader
            eyebrow="Your projects"
            title="Recent projects"
            description="Open a project to review requirements, answer questions, and generate its brief."
          />

          <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {filters.map((filter) => {
                const active = statusFilter === filter.value;
                return (
                  <button
                    key={filter.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(filter.value)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                      active
                        ? "border-violet-400/35 bg-violet-500/15 text-violet-100"
                        : "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:text-slate-200",
                    )}
                  >
                    {filter.label}
                    <span className={active ? "text-violet-300" : "text-slate-600"}>
                      {filter.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="w-full lg:w-64">
              <Input
                type="search"
                aria-label="Search projects"
                placeholder="Search projects…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                leadingIcon={<Search className="size-4" aria-hidden />}
                className="h-10"
              />
            </div>
          </div>

          {filtered.length > 0 ? (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {filtered.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={SearchX}
              title="No projects match those filters"
              description="Try a different project name, industry, or status. Your projects are still here."
              className="mt-5"
              compact
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setStatusFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          )}
        </section>

        {/* Side column */}
        <aside className="min-w-0 space-y-5">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-500/10 text-emerald-200">
                  <FileText className="size-4" aria-hidden />
                </span>
                <h2 className="text-sm font-semibold text-white">Recently generated briefs</h2>
              </div>
              <span className="text-[11px] text-slate-500">{latestBriefs.length}</span>
            </div>

            {latestBriefs.length > 0 ? (
              <div className="mt-4 space-y-2">
                {latestBriefs.map(({ project, brief }) => {
                  const audit = AUDIT_STATUS_META[brief.auditStatus];
                  return (
                    <Link
                      key={brief.id}
                      href={`/projects/${project.id}/brief`}
                      className="group flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.022] p-3 transition hover:border-violet-400/20 hover:bg-white/[0.04]"
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-slate-400 transition group-hover:text-violet-200">
                        <FileText className="size-3.5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-slate-100">
                          {project.title}
                        </span>
                        <span className="mt-1 block text-[11px] text-slate-500">
                          Version {brief.version} · {formatDate(brief.createdAt)}
                        </span>
                        <Badge tone={audit.tone} className="mt-2">
                          {audit.label}
                        </Badge>
                      </span>
                      <ArrowUpRight
                        className="mt-1 size-3.5 shrink-0 text-slate-600 transition group-hover:text-violet-200"
                        aria-hidden
                      />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-white/10 px-4 py-5 text-center">
                <p className="text-[13px] text-slate-400">No briefs generated yet.</p>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">
                  Clear the questions, review requirements, then generate an audited brief.
                </p>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg border border-amber-400/20 bg-amber-500/10 text-amber-200">
                <MessageCircleQuestion className="size-4" aria-hidden />
              </span>
              <h2 className="text-sm font-semibold text-white">Up next</h2>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              High-impact client decisions still waiting for an answer.
            </p>

            {upNext.length > 0 ? (
              <div className="mt-4 space-y-3">
                {upNext.map(({ project, question }) => {
                  const priority = PRIORITY_META[question.priority];
                  return (
                    <Link
                      key={question.id}
                      href={`/projects/${project.id}/questions`}
                      className="group block rounded-xl border border-white/[0.06] bg-white/[0.022] p-3 transition hover:border-violet-400/20 hover:bg-white/[0.04]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={priority.tone}>{priority.label} priority</Badge>
                        <span className="truncate text-[10px] text-slate-500">{project.title}</span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-[13px] leading-5 text-slate-200">
                        {question.question}
                      </p>
                      <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-violet-300/90 transition group-hover:text-violet-200">
                        Answer question
                        <ArrowRight className="size-3" aria-hidden />
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-400/15 bg-emerald-500/[0.06] px-3.5 py-3">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden />
                <p className="text-xs leading-5 text-emerald-100/80">
                  No open questions across your projects. Review requirements or generate the next brief.
                </p>
              </div>
            )}
          </Card>

          {demo ? (
            <div className="rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">
                Demo workspace
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                These projects are realistic mock data. Changes you make stay in this browser
                and are not saved to a database.
              </p>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
