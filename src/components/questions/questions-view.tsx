"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  MessageCircleQuestion,
  SearchX,
  SkipForward,
} from "lucide-react";
import { ProjectMissing } from "@/components/projects/project-missing";
import { ProjectError } from "@/components/projects/project-error";
import { QuestionCard } from "@/components/questions/question-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form-controls";
import { Progress } from "@/components/ui/progress";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useProject } from "@/lib/hooks/use-project";
import { PRIORITY_META, PRIORITY_ORDER } from "@/lib/status";
import { cn, percent } from "@/lib/utils";
import type { Priority, QuestionStatus } from "@/types";

type StatusFilter = "all" | "open" | "answered" | "skipped" | "undecided";
type PriorityFilter = "all" | Priority;

const STATUS_ORDER: StatusFilter[] = [
  "all",
  "open",
  "answered",
  "skipped",
  "undecided",
];

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  all: "All",
  open: "Open",
  answered: "Answered",
  skipped: "Skipped",
  undecided: "Undecided",
};

const SORT_ORDER: Record<QuestionStatus, number> = {
  open: 0,
  undecided: 1,
  skipped: 2,
  answered: 3,
  resolved: 4,
};

export function QuestionsView() {
  const params = useParams<{ id: string }>();
  const { project, ready, error, reload } = useProject(params.id);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");

  if (!ready) return <PageSkeleton />;
  if (error) return <ProjectError error={error} onRetry={reload} />;
  if (!project) return <ProjectMissing />;

  const requirementById = new Map(
    project.requirements.map((requirement) => [requirement.id, requirement]),
  );
  const total = project.questions.length;
  const openCount = project.questions.filter((question) => question.status === "open").length;
  const answeredCount = project.questions.filter((question) => question.status === "answered").length;
  const skippedCount = project.questions.filter((question) => question.status === "skipped").length;
  const undecidedCount = project.questions.filter((question) => question.status === "undecided").length;
  const handledCount = total - openCount;
  const unresolvedCount = openCount + skippedCount + undecidedCount;
  const openHighCount = project.questions.filter(
    (question) => question.status === "open" && question.priority === "high",
  ).length;

  const counts: Record<StatusFilter, number> = {
    all: total,
    open: openCount,
    answered: answeredCount,
    skipped: skippedCount,
    undecided: undecidedCount,
  };

  const filtered = project.questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => {
      const matchesStatus =
        statusFilter === "all" || question.status === statusFilter;
      const matchesPriority =
        priorityFilter === "all" || question.priority === priorityFilter;
      return matchesStatus && matchesPriority;
    })
    .sort(
      (a, b) =>
        SORT_ORDER[a.question.status] - SORT_ORDER[b.question.status] ||
        PRIORITY_ORDER[a.question.priority] - PRIORITY_ORDER[b.question.priority] ||
        a.index - b.index,
    )
    .map(({ question }) => question);

  const hasFilters = statusFilter !== "all" || priorityFilter !== "all";
  // The client interview asks one question at a time. The first open question
  // is shown until it is answered, skipped or marked undecided. The "All" tab
  // keeps the full history available.
  const focusMode = statusFilter === "open";
  const visible = focusMode ? filtered.slice(0, 1) : filtered;

  function clearFilters() {
    setStatusFilter("all");
    setPriorityFilter("all");
  }

  if (total === 0) {
    return (
      <div className="space-y-5">
        <SectionHeader
          eyebrow="Clarification"
          title="Questions for the client"
          description="AI-generated questions make missing decisions visible before they become delivery surprises."
        />
        <EmptyState
          icon={MessageCircleQuestion}
          title="No clarification questions yet"
          description="This project has no questions attached. Review its requirements and gaps to see what still needs a client decision."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="Clarification"
        title="Questions for the client"
        description="Each question explains why the answer matters and links to the requirement it affects. Answers are validated before they update scope."
        action={
          openHighCount > 0 ? (
            <Badge tone="rose" dot size="md">
              {openHighCount} high-priority open
            </Badge>
          ) : (
            <Badge tone="green" size="md">
              No high-priority questions open
            </Badge>
          )
        }
      />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-white">Completion progress</p>
              <p className="text-xs text-slate-400">
                <span className="font-semibold text-white">{handledCount}</span> of {total}{" "}
                handled · {percent(handledCount, total)}%
              </p>
            </div>
            <Progress
              value={percent(handledCount, total)}
              className="mt-3 h-2"
              label="Question completion progress"
            />
            <div className="mt-3.5 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
                {answeredCount} answered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-amber-400" aria-hidden />
                {undecidedCount} undecided
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-slate-500" aria-hidden />
                {skippedCount} skipped
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-sky-400" aria-hidden />
                {openCount} open
              </span>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-slate-500">
              Skipped and undecided questions count as handled for progress, but they stay
              unresolved in the risk report and the project brief.
            </p>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-3 lg:w-[350px]">
            <div className="rounded-xl border border-sky-400/15 bg-sky-500/[0.06] p-3.5">
              <p className="text-[10.5px] text-sky-200/70">Open</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-white">
                {openCount}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-400/15 bg-emerald-500/[0.06] p-3.5">
              <p className="text-[10.5px] text-emerald-200/70">Answered</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-white">
                {answeredCount}
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/15 bg-amber-500/[0.06] p-3.5">
              <p className="text-[10.5px] text-amber-200/70">Unresolved</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-white">
                {unresolvedCount}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {STATUS_ORDER.map((status) => {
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
                {STATUS_FILTER_LABELS[status]}
                <span className={active ? "text-violet-300" : "text-slate-600"}>
                  {counts[status]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-[11px] text-slate-500">Priority</span>
          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value as PriorityFilter)}
            className="h-10 w-40"
          >
            <option value="all">All priorities</option>
            {(Object.keys(PRIORITY_META) as Priority[]).map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_META[priority].label} priority
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <p>
          {focusMode && filtered.length > 0 ? (
            <>
              Question <span className="font-medium text-slate-300">1</span> of{" "}
              {filtered.length} open · one at a time
            </>
          ) : (
            <>
              Showing <span className="font-medium text-slate-300">{filtered.length}</span> of{" "}
              {total} questions
            </>
          )}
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

      {filtered.length > 0 ? (
        <div className="space-y-4">
          {visible.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              projectId={project.id}
              requirement={
                question.requirementId
                  ? requirementById.get(question.requirementId)
                  : undefined
              }
            />
          ))}
          {focusMode ? (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4 text-[11px] leading-5 text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <p>
                Answer this question to see the next one. New follow-up questions appear here
                automatically.
              </p>
              <Button variant="secondary" size="sm" onClick={() => setStatusFilter("all")}>
                Show all questions
              </Button>
            </div>
          ) : null}
        </div>
      ) : statusFilter === "open" && openCount === 0 && priorityFilter === "all" ? (
        <EmptyState
          icon={CheckCircle2}
          title="No open questions remain"
          description="Every question has been answered, skipped, or marked undecided. Skipped and undecided items are still listed under their own filters and remain unresolved in the brief."
          compact
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Show all questions
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={SearchX}
          title="No questions match these filters"
          description="Try another status or priority. Every generated question is still available."
          compact
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      )}

      <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4 text-[11px] leading-5 text-slate-500">
        <SkipForward className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
        <p>
          <span className="font-medium text-slate-300">Validation is explicit:</span> the AI
          Answer Validator checks each answer for clarity and conflicts. An accepted answer is
          recorded with its original wording and returns any linked requirement to pending
          review. Unclear or conflicting answers stay open and can add a follow-up question.
          Skipped or undecided questions never update a requirement.
        </p>
      </div>
    </div>
  );
}
