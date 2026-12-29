"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  SearchX,
  ShieldAlert,
} from "lucide-react";
import { ProjectMissing } from "@/components/projects/project-missing";
import { ProjectError } from "@/components/projects/project-error";
import { RiskCard } from "@/components/risks/risk-card";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form-controls";
import { PageSkeleton } from "@/components/ui/skeleton";
import { isDemoMode } from "@/lib/config";
import { useProject } from "@/lib/hooks/use-project";
import {
  GAP_KINDS,
  GAP_KIND_META,
  SEVERITY_META,
} from "@/lib/status";
import { cn } from "@/lib/utils";
import type { GapKind, Severity } from "@/types";

type KindFilter = "all" | GapKind;
type SeverityFilter = "all" | Severity;
type StatusFilter = "all" | "open" | "resolved";

const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function RisksView() {
  const params = useParams<{ id: string }>();
  const { project, ready, error, reload } = useProject(params.id);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  if (!ready) return <PageSkeleton />;
  if (error) return <ProjectError error={error} onRetry={reload} />;
  if (!project) return <ProjectMissing />;

  const total = project.gaps.length;
  const openGaps = project.gaps.filter((gap) => gap.status === "open");
  const addressedCount = total - openGaps.length;
  const highSeverityOpen = openGaps.filter(
    (gap) => gap.severity === "high" || gap.severity === "critical",
  ).length;

  const requirementById = new Map(
    project.requirements.map((requirement) => [requirement.id, requirement]),
  );
  const openQuestionRequirementIds = new Set(
    project.questions
      .filter(
        (question) =>
          question.status !== "answered" && question.status !== "resolved",
      )
      .map((question) => question.requirementId)
      .filter((value): value is string => Boolean(value)),
  );

  const kindCounts = GAP_KINDS.reduce<Record<GapKind, number>>(
    (counts, kind) => {
      counts[kind] = project.gaps.filter((gap) => gap.kind === kind).length;
      return counts;
    },
    {
      missing_information: 0,
      ambiguity: 0,
      contradiction: 0,
      dependency: 0,
      risk: 0,
    },
  );

  const filtered = project.gaps
    .filter((gap) => {
      const matchesKind = kindFilter === "all" || gap.kind === kindFilter;
      const matchesSeverity =
        severityFilter === "all" || gap.severity === severityFilter;
      const matchesStatus = statusFilter === "all" || gap.status === statusFilter;
      return matchesKind && matchesSeverity && matchesStatus;
    })
    .sort(
      (a, b) =>
        Number(b.status === "open") - Number(a.status === "open") ||
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
    );

  const hasFilters =
    kindFilter !== "all" || severityFilter !== "all" || statusFilter !== "all";

  function clearFilters() {
    setKindFilter("all");
    setSeverityFilter("all");
    setStatusFilter("all");
  }

  if (total === 0) {
    return (
      <div className="space-y-5">
        <SectionHeader
          eyebrow="Gap & risk analysis"
          title="What the idea leaves open"
          description="Missing information, ambiguous wording, contradictions, dependencies, and risks are collected here before they affect delivery."
        />
        <EmptyState
          icon={ShieldAlert}
          title="No gaps or risks recorded"
          description="The mock analysis did not flag any gaps for this project. Re-run analysis from a new project if the source idea changes."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="Gap & risk analysis"
        title="What the idea leaves open"
        description="Missing information, unclear wording, contradictions, dependencies, and delivery risks — each with its impact and a suggested resolution."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1020] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400">Open items</p>
            <AlertTriangle className="size-4 text-amber-300" aria-hidden />
          </div>
          <p className="mt-2.5 text-3xl font-semibold tracking-tight text-white">
            {openGaps.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Still need a decision or a fix
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1020] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400">High severity open</p>
            <ShieldAlert className="size-4 text-rose-300" aria-hidden />
          </div>
          <p className="mt-2.5 text-3xl font-semibold tracking-tight text-white">
            {highSeverityOpen}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Review these before the brief is shared
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1020] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400">Addressed</p>
            <CheckCircle2 className="size-4 text-emerald-300" aria-hidden />
          </div>
          <p className="mt-2.5 text-3xl font-semibold tracking-tight text-white">
            {addressedCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Resolved by a client decision or review
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              aria-pressed={kindFilter === "all"}
              onClick={() => setKindFilter("all")}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                kindFilter === "all"
                  ? "border-violet-400/35 bg-violet-500/15 text-violet-100"
                  : "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:text-slate-200",
              )}
            >
              All
              <span className={kindFilter === "all" ? "text-violet-300" : "text-slate-600"}>
                {total}
              </span>
            </button>
            {GAP_KINDS.map((kind) => {
              const meta = GAP_KIND_META[kind];
              const active = kindFilter === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setKindFilter(kind)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                    active
                      ? "border-violet-400/35 bg-violet-500/15 text-violet-100"
                      : "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:text-slate-200",
                  )}
                >
                  {meta.label}
                  <span className={active ? "text-violet-300" : "text-slate-600"}>
                    {kindCounts[kind]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(event) => setSeverityFilter(event.target.value as SeverityFilter)}
              className="h-10 w-full sm:w-40"
            >
              <option value="all">All severities</option>
              {(Object.keys(SEVERITY_META) as Severity[]).map((severity) => (
                <option key={severity} value={severity}>
                  {SEVERITY_META[severity].label} severity
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              className="h-10 w-full sm:w-36"
            >
              <option value="all">Any status</option>
              <option value="open">Open</option>
              <option value="resolved">Addressed</option>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            Showing <span className="font-medium text-slate-300">{filtered.length}</span> of{" "}
            {total} items
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="font-medium text-violet-300/85 transition hover:text-violet-200"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="space-y-4">
          {filtered.map((gap, index) => {
            const linkedRequirements = gap.requirementIds
              .map((requirementId) => requirementById.get(requirementId))
              .filter((requirement): requirement is NonNullable<typeof requirement> =>
                Boolean(requirement),
              );
            return (
              <RiskCard
                key={gap.id}
                gap={gap}
                projectId={project.id}
                linkedRequirements={linkedRequirements}
                hasOpenQuestion={gap.requirementIds.some((requirementId) =>
                  openQuestionRequirementIds.has(requirementId),
                )}
                defaultOpen={index === 0 && gap.status === "open"}
              />
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={SearchX}
          title="No gaps match these filters"
          description="Try a different kind, severity, or status. Every flagged item is still available."
          compact
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      )}

      <div className="flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4">
        <Info className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
        <p className="text-[11px] leading-5 text-slate-500">
          <span className="font-medium text-slate-300">These are analysis notes, not client statements.</span>{" "}
          {isDemoMode
            ? "Risks, gaps, contradictions, and dependencies are inferred by the mock analyser. In the demo service, answering a linked question marks the related gaps as addressed and updates the requirement evidence."
            : "Risks, gaps, contradictions, and dependencies are proposed by the AI analysis and answer validation steps. Answering a linked question can resolve related gaps and update requirement evidence."}{" "}
          Unresolved items always stay visible in the brief audit.
        </p>
      </div>
    </div>
  );
}
