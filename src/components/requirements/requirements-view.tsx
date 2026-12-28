"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Info, Search, SearchX } from "lucide-react";
import { ProjectMissing } from "@/components/projects/project-missing";
import { ProjectError } from "@/components/projects/project-error";
import { RequirementCard } from "@/components/requirements/requirement-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/form-controls";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useProject } from "@/lib/hooks/use-project";
import {
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_CATEGORY_LABELS,
  REQUIREMENT_STATUS_META,
} from "@/lib/status";
import { cn } from "@/lib/utils";
import type { RequirementCategory, RequirementStatus } from "@/types";

type StatusFilter = "all" | RequirementStatus;
type CategoryFilter = "all" | RequirementCategory;

const STATUS_ORDER: RequirementStatus[] = [
  "confirmed",
  "unclear",
  "assumption",
  "missing",
];

export function RequirementsView() {
  const params = useParams<{ id: string }>();
  const { project, ready, error, reload } = useProject(params.id);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  if (!ready) return <PageSkeleton />;
  if (error) return <ProjectError error={error} onRetry={reload} />;
  if (!project) return <ProjectMissing />;

  const counts = {
    all: project.requirements.length,
    confirmed: project.requirements.filter((requirement) => requirement.status === "confirmed").length,
    unclear: project.requirements.filter((requirement) => requirement.status === "unclear").length,
    assumption: project.requirements.filter((requirement) => requirement.status === "assumption").length,
    missing: project.requirements.filter((requirement) => requirement.status === "missing").length,
  };

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = project.requirements.filter((requirement) => {
    const matchesStatus =
      statusFilter === "all" || requirement.status === statusFilter;
    const matchesCategory =
      categoryFilter === "all" || requirement.category === categoryFilter;
    const matchesQuery =
      normalizedQuery.length === 0 ||
      [
        requirement.code,
        requirement.title,
        requirement.description,
        requirement.evidence,
      ].some((value) => value.toLowerCase().includes(normalizedQuery));
    return matchesStatus && matchesCategory && matchesQuery;
  });

  const hasFilters =
    query.trim().length > 0 || statusFilter !== "all" || categoryFilter !== "all";

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setCategoryFilter("all");
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="Evidence ledger"
        title="Extracted requirements"
        description="Every requirement keeps its source evidence. Status shows how well it is known; approval shows whether a person has accepted it."
        action={
          <Badge tone="neutral" className="hidden sm:inline-flex">
            {project.requirements.length} items
          </Badge>
        }
      />

      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-violet-400/20 bg-violet-500/10 text-violet-200">
            <Info className="size-4" aria-hidden />
          </span>
          <div>
            <p className="text-[13px] font-medium text-slate-200">
              Classification is not approval.
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Confirmed means the idea or a client answer states it. Unclear means it is
              mentioned without enough detail. Assumption means the AI suggested it. Missing
              means it is needed but not stated. Approval is a separate review decision.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              {STATUS_ORDER.map((status) => {
                const meta = REQUIREMENT_STATUS_META[status];
                return (
                  <span
                    key={status}
                    className="inline-flex items-center gap-1.5 text-[11px] text-slate-400"
                  >
                    <span className={cn("size-1.5 rounded-full", meta.bar)} aria-hidden />
                    <span className="font-medium text-slate-200">{meta.label}</span>
                    <span className="hidden text-slate-500 md:inline">— {meta.description}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              aria-pressed={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                statusFilter === "all"
                  ? "border-violet-400/35 bg-violet-500/15 text-violet-100"
                  : "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:text-slate-200",
              )}
            >
              All
              <span className={statusFilter === "all" ? "text-violet-300" : "text-slate-600"}>
                {counts.all}
              </span>
            </button>
            {STATUS_ORDER.map((status) => {
              const meta = REQUIREMENT_STATUS_META[status];
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                    active
                      ? "border-violet-400/35 bg-violet-500/15 text-violet-100"
                      : "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:text-slate-200",
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", meta.bar)} aria-hidden />
                  {meta.label}
                  <span className={active ? "text-violet-300" : "text-slate-600"}>
                    {counts[status]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="w-full sm:w-64">
              <Input
                type="search"
                aria-label="Search requirements"
                placeholder="Search title, code, evidence…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                leadingIcon={<Search className="size-4" aria-hidden />}
                className="h-10"
              />
            </div>
            <div className="w-full sm:w-48">
              <Select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value as CategoryFilter)}
                className="h-10"
              >
                <option value="all">All categories</option>
                {REQUIREMENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {REQUIREMENT_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            Showing <span className="font-medium text-slate-300">{filtered.length}</span> of{" "}
            {project.requirements.length} requirements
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
        <div className="space-y-3.5">
          {filtered.map((requirement) => (
            <RequirementCard
              key={requirement.id}
              requirement={requirement}
              projectId={project.id}
              linkedQuestions={project.questions.filter(
                (question) => question.requirementId === requirement.id,
              )}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={SearchX}
          title="No requirements match these filters"
          description="Try a different status, category, or search term. All extracted requirements are still available."
          compact
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      )}
    </div>
  );
}
