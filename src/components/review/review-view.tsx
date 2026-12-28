"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  EyeOff,
  Info,
  Lock,
  MessageCircleQuestion,
  Pencil,
  Quote,
  RotateCcw,
  Search,
  SearchX,
  ShieldAlert,
  X,
} from "lucide-react";
import { ProjectMissing } from "@/components/projects/project-missing";
import { ProjectError } from "@/components/projects/project-error";
import {
  ApprovalStatusBadge,
  RequirementStatusBadge,
} from "@/components/requirements/requirement-badges";
import { EditRequirementDialog } from "@/components/review/edit-requirement-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/form-controls";
import { Progress } from "@/components/ui/progress";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useProject } from "@/lib/hooks/use-project";
import { useProjects } from "@/lib/providers/project-provider";
import {
  PRIORITY_META,
  PRIORITY_ORDER,
  QUESTION_STATUS_META,
  REQUIREMENT_CATEGORY_LABELS,
  REQUIREMENT_STATUS_META,
  SOURCE_TYPE_LABELS,
} from "@/lib/status";
import { projectPath } from "@/lib/project-links";
import { cn, percent } from "@/lib/utils";
import type {
  Question,
  Requirement,
  ReviewDecision,
} from "@/types";

type FilterValue = "all" | "pending" | "approved" | "rejected" | "unresolved";

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "unresolved", label: "Unresolved" },
];

function isUnresolved(requirement: Requirement): boolean {
  if (requirement.approvalStatus === "rejected") return false;
  if (requirement.status === "missing") return true;
  return (
    requirement.status !== "confirmed" &&
    requirement.approvalStatus !== "approved"
  );
}

function matchesFilter(requirement: Requirement, filter: FilterValue): boolean {
  if (filter === "all") return true;
  if (filter === "pending") return requirement.approvalStatus === "pending";
  if (filter === "approved") return requirement.approvalStatus === "approved";
  if (filter === "rejected") return requirement.approvalStatus === "rejected";
  return isUnresolved(requirement);
}

function reviewGroup(requirement: Requirement): number {
  if (requirement.approvalStatus === "pending") return 0;
  if (requirement.approvalStatus === "rejected") return 1;
  return 2;
}

interface ReviewItemProps {
  requirement: Requirement;
  projectId: string;
  linkedQuestions: Question[];
  busy: ReviewDecision | null;
  onApprove: () => void;
  onRejectRequest: () => void;
  onReopen: () => void;
  onEdit: () => void;
}

function ReviewItem({
  requirement,
  projectId,
  linkedQuestions,
  busy,
  onApprove,
  onRejectRequest,
  onReopen,
  onEdit,
}: ReviewItemProps) {
  const priority = PRIORITY_META[requirement.priority];
  const openLinkedQuestions = linkedQuestions.filter(
    (question) => question.status !== "answered" && question.status !== "resolved",
  );
  const missing = requirement.status === "missing";
  const approved = requirement.approvalStatus === "approved";
  const rejected = requirement.approvalStatus === "rejected";
  const pending = requirement.approvalStatus === "pending";
  const itemBusy = busy !== null;

  return (
    <article
      id={`review-${requirement.id}`}
      className={cn(
        "scroll-mt-24 rounded-2xl border p-5 shadow-[0_18px_50px_-35px_rgba(0,0,0,0.9)] transition",
        approved && "border-emerald-400/[0.16] bg-emerald-500/[0.028]",
        rejected && "border-rose-400/[0.16] bg-rose-500/[0.025]",
        pending && "border-white/[0.075] bg-[#0d1020]",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] font-medium tracking-wide text-violet-300/85">
          {requirement.code}
        </span>
        <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[10.5px] font-medium leading-none text-slate-400">
          {REQUIREMENT_CATEGORY_LABELS[requirement.category]}
        </span>
        <Badge tone={priority.tone}>{priority.label} priority</Badge>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <RequirementStatusBadge status={requirement.status} size="md" />
          <ApprovalStatusBadge status={requirement.approvalStatus} size="md" />
        </div>
      </div>

      <h3 className="mt-3.5 text-pretty text-[17px] font-semibold leading-6 tracking-tight text-white">
        {requirement.title}
      </h3>
      <p className="mt-1.5 max-w-4xl text-sm leading-6 text-slate-400">
        {requirement.description}
      </p>

      <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.022] p-3.5 sm:flex-row sm:items-start">
        <Quote className="mt-0.5 size-4 shrink-0 text-violet-300/80" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-6 text-slate-200">“{requirement.evidence}”</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone="sky">{SOURCE_TYPE_LABELS[requirement.sourceType]}</Badge>
            <span className="text-[11px] text-slate-500">
              Classification stays visible after approval
            </span>
          </div>
        </div>
      </div>

      {/* Context for the reviewer */}
      {missing && pending ? (
        <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-rose-400/20 bg-rose-500/[0.065] p-3.5">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-rose-200" aria-hidden />
          <p className="text-xs leading-5 text-rose-100/85">
            <span className="font-medium text-rose-100">Missing evidence.</span> This item
            cannot be approved or rejected yet. Capture the missing information first, then
            review it again.
          </p>
        </div>
      ) : null}

      {requirement.status === "assumption" && pending ? (
        <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-violet-400/20 bg-violet-500/[0.07] p-3.5">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-violet-200" aria-hidden />
          <p className="text-xs leading-5 text-violet-100/85">
            <span className="font-medium text-violet-100">AI assumption — not confirmed.</span>{" "}
            Approve only after the client explicitly agrees to include this in scope. Approval
            will not change its classification; it will still read as an assumption.
          </p>
        </div>
      ) : null}

      {requirement.status === "unclear" && pending ? (
        <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-400/20 bg-amber-500/[0.065] p-3.5">
          <Info className="mt-0.5 size-4 shrink-0 text-amber-200" aria-hidden />
          <p className="text-xs leading-5 text-amber-100/85">
            <span className="font-medium text-amber-100">Unclear detail.</span> Approving
            accepts this wording for scope. It does not make the detail precise or change the
            Unclear label.
          </p>
        </div>
      ) : null}

      {approved && requirement.status !== "confirmed" ? (
        <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-emerald-400/15 bg-emerald-500/[0.05] p-3.5">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-200" aria-hidden />
          <p className="text-xs leading-5 text-emerald-100/80">
            Approved for scope with its classification left visible as{" "}
            <span className="font-medium">
              {REQUIREMENT_STATUS_META[requirement.status].label.toLowerCase()}
            </span>
            . Anyone reading the brief can still see how strong the evidence is.
          </p>
        </div>
      ) : null}

      {rejected ? (
        <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-rose-400/15 bg-rose-500/[0.05] p-3.5">
          <X className="mt-0.5 size-4 shrink-0 text-rose-200" aria-hidden />
          <p className="text-xs leading-5 text-rose-100/80">
            <span className="font-medium text-rose-100">Excluded from the brief.</span> This
            requirement stays in the project record and the activity log as a rejected item.
          </p>
        </div>
      ) : null}

      {openLinkedQuestions.length > 0 ? (
        <div className="mt-3.5 rounded-xl border border-white/[0.07] bg-white/[0.022] p-3.5">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-500">
            <MessageCircleQuestion className="size-3.5 text-sky-300/80" aria-hidden />
            Unresolved linked question
          </div>
          <div className="mt-2.5 space-y-2">
            {openLinkedQuestions.map((question) => {
              const status = QUESTION_STATUS_META[question.status];
              return (
                <Link
                  key={question.id}
                  href={`${projectPath(projectId)}/questions#question-${question.id}`}
                  className="group flex items-start justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 transition hover:border-violet-400/25 hover:bg-white/[0.04]"
                >
                  <span className="text-xs leading-5 text-slate-300">{question.question}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Badge tone={status.tone}>{status.label}</Badge>
                    <ArrowUpRight
                      className="size-3.5 text-slate-500 transition group-hover:text-violet-200"
                      aria-hidden
                    />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-col gap-3 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-5 text-slate-500">
          {pending && !missing
            ? "No decision recorded yet. Approving confirms this item for scope."
            : approved
              ? "Approved for scope. You can undo this decision or reject the item."
              : rejected
                ? "Rejected in review. Reopen it to return it to pending."
                : "Evidence is missing. Add the client answer before making a decision."}
        </p>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <Button
            variant="secondary"
            size="sm"
            onClick={onEdit}
            disabled={itemBusy}
            leftIcon={<Pencil className="size-3.5" aria-hidden />}
          >
            Edit wording
          </Button>

          {pending && !missing ? (
            <>
              <Button
                variant="danger"
                size="sm"
                onClick={onRejectRequest}
                disabled={itemBusy}
                leftIcon={<X className="size-3.5" aria-hidden />}
              >
                Reject
              </Button>
              <Button
                size="sm"
                onClick={onApprove}
                loading={busy === "approved"}
                disabled={itemBusy && busy !== "approved"}
                leftIcon={busy === "approved" ? undefined : <Check className="size-3.5" aria-hidden />}
              >
                Approve
              </Button>
            </>
          ) : null}

          {approved ? (
            <>
              <Button
                variant="danger"
                size="sm"
                onClick={onRejectRequest}
                disabled={itemBusy}
                leftIcon={<X className="size-3.5" aria-hidden />}
              >
                Reject
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={onReopen}
                loading={busy === "pending"}
                disabled={itemBusy && busy !== "pending"}
                leftIcon={busy === "pending" ? undefined : <RotateCcw className="size-3.5" aria-hidden />}
              >
                Undo approval
              </Button>
            </>
          ) : null}

          {rejected ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={onReopen}
              loading={busy === "pending"}
              disabled={itemBusy && busy !== "pending"}
              leftIcon={busy === "pending" ? undefined : <RotateCcw className="size-3.5" aria-hidden />}
            >
              Reopen review
            </Button>
          ) : null}

          {missing && pending ? (
            <>
              <Button
                size="sm"
                disabled
                title="Missing items need evidence before they can be approved."
                leftIcon={<Check className="size-3.5" aria-hidden />}
              >
                Approve
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled
                title="Missing items need evidence before a review decision."
                leftIcon={<X className="size-3.5" aria-hidden />}
              >
                Reject
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function ReviewView() {
  const params = useParams<{ id: string }>();
  const { project, ready, error, reload } = useProject(params.id);
  const { reviewRequirement } = useProjects();
  const { toast } = useToast();

  const [filter, setFilter] = useState<FilterValue>("all");
  const [query, setQuery] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Requirement | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Requirement | null>(null);
  const [rejecting, setRejecting] = useState(false);

  if (!ready) return <PageSkeleton />;
  if (error) return <ProjectError error={error} onRetry={reload} />;
  if (!project) return <ProjectMissing />;

  const projectId = project.id;
  const total = project.requirements.length;
  const approvedCount = project.requirements.filter(
    (requirement) => requirement.approvalStatus === "approved",
  ).length;
  const rejectedCount = project.requirements.filter(
    (requirement) => requirement.approvalStatus === "rejected",
  ).length;
  const pendingCount = project.requirements.filter(
    (requirement) => requirement.approvalStatus === "pending",
  ).length;
  const unresolvedCount = project.requirements.filter(isUnresolved).length;
  const reviewedCount = approvedCount + rejectedCount;

  const filterCounts: Record<FilterValue, number> = {
    all: total,
    pending: pendingCount,
    approved: approvedCount,
    rejected: rejectedCount,
    unresolved: unresolvedCount,
  };

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = project.requirements
    .map((requirement, index) => ({ requirement, index }))
    .filter(({ requirement }) => {
      const matchesStatus = matchesFilter(requirement, filter);
      const matchesQuery =
        normalizedQuery.length === 0 ||
        [
          requirement.code,
          requirement.title,
          requirement.description,
          requirement.evidence,
        ].some((value) => value.toLowerCase().includes(normalizedQuery));
      return matchesStatus && matchesQuery;
    })
    .sort(
      (a, b) =>
        reviewGroup(a.requirement) - reviewGroup(b.requirement) ||
        Number(isUnresolved(b.requirement)) - Number(isUnresolved(a.requirement)) ||
        PRIORITY_ORDER[a.requirement.priority] - PRIORITY_ORDER[b.requirement.priority] ||
        a.index - b.index,
    )
    .map(({ requirement }) => requirement);

  const hasFilters = filter !== "all" || query.trim().length > 0;

  function clearFilters() {
    setFilter("all");
    setQuery("");
  }

  function busyDecisionFor(requirementId: string): ReviewDecision | null {
    if (!busyKey) return null;
    const [id, decision] = busyKey.split(":");
    if (id !== requirementId) return null;
    return decision as ReviewDecision;
  }

  async function handleDecision(requirement: Requirement, decision: ReviewDecision) {
    setBusyKey(`${requirement.id}:${decision}`);
    try {
      await reviewRequirement(projectId, requirement.id, decision);
      await reload();
      if (decision === "approved") {
        const classification =
          requirement.status !== "confirmed"
            ? ` Its classification remains ${REQUIREMENT_STATUS_META[requirement.status].label.toLowerCase()} so the evidence stays visible.`
            : "";
        toast({
          title: "Requirement approved",
          description: `${requirement.code} is approved for scope.${classification}`,
          variant: "success",
        });
      } else if (decision === "pending") {
        toast({
          title: "Requirement returned to review",
          description: `${requirement.code} is pending again. No evidence or classification changed.`,
          variant: "info",
        });
      }
    } catch (error) {
      toast({
        title: "Review decision not saved",
        description:
          error instanceof Error ? error.message : "Please try again in a moment.",
        variant: "error",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReject() {
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      await reviewRequirement(projectId, rejectTarget.id, "rejected");
      await reload();
      toast({
        title: "Requirement rejected",
        description: `${rejectTarget.code} is excluded from future briefs and kept in the activity log. You can reopen it later.`,
        variant: "info",
      });
      setRejectTarget(null);
    } catch (error) {
      toast({
        title: "Requirement not rejected",
        description:
          error instanceof Error ? error.message : "Please try again in a moment.",
        variant: "error",
      });
    } finally {
      setRejecting(false);
    }
  }

  if (total === 0) {
    return (
      <div className="space-y-5">
        <SectionHeader
          eyebrow="Requirement review"
          title="Approve what is agreed. Reject what is not."
          description="Every item shows its evidence and classification before you make a decision."
        />
        <EmptyState
          icon={CheckCircle2}
          title="No requirements to review"
          description="This project has no extracted requirements yet. Return to the overview to see what the analysis produced."
          action={
            <Link
              href={projectPath(project.id)}
              className="text-sm font-semibold text-violet-300 hover:text-violet-200"
            >
              Back to overview
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="Requirement review"
        title="Approve what is agreed. Reject what is not."
        description="Classification shows how well an item is known. Approval is your explicit decision about whether it belongs in scope. The two are never merged."
        action={
          unresolvedCount > 0 ? (
            <Badge tone="amber" dot size="md">
              {unresolvedCount} unresolved
            </Badge>
          ) : (
            <Badge tone="green" size="md">
              No unresolved items
            </Badge>
          )
        }
      />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-white">Review progress</p>
              <p className="text-xs text-slate-400">
                <span className="font-semibold text-white">{reviewedCount}</span> of {total}{" "}
                reviewed · {percent(reviewedCount, total)}%
              </p>
            </div>
            <Progress
              value={percent(reviewedCount, total)}
              className="mt-3 h-2"
              label="Requirement review progress"
            />
            <div className="mt-3.5 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
                {approvedCount} approved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-rose-400" aria-hidden />
                {rejectedCount} rejected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-amber-400" aria-hidden />
                {pendingCount} pending
              </span>
            </div>
            <p className="mt-3 max-w-2xl text-[11px] leading-5 text-slate-500">
              Approving an unclear or assumed item confirms it for scope, but its
              classification stays visible. Missing items cannot be approved until the client
              supplies evidence.
            </p>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-3 lg:w-[350px]">
            <div className="rounded-xl border border-emerald-400/15 bg-emerald-500/[0.06] p-3.5">
              <p className="text-[10.5px] text-emerald-200/70">Approved</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-white">
                {approvedCount}
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/15 bg-amber-500/[0.06] p-3.5">
              <p className="text-[10.5px] text-amber-200/70">Pending</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-white">
                {pendingCount}
              </p>
            </div>
            <div className="rounded-xl border border-rose-400/15 bg-rose-500/[0.06] p-3.5">
              <p className="text-[10.5px] text-rose-200/70">Unresolved</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-white">
                {unresolvedCount}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-violet-400/15 bg-violet-500/[0.055] px-4 py-3">
          <Lock className="mt-0.5 size-3.5 shrink-0 text-violet-300" aria-hidden />
          <p className="text-[11px] leading-5 text-violet-100/75">
            <span className="font-medium text-violet-100">Evidence stays locked.</span> Editing
            wording, changing category, or approving an item never edits its source quote.
            Rejected items remain in the activity log and are excluded from briefs.
          </p>
        </div>
      </Card>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {FILTERS.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.value)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                  active
                    ? "border-violet-400/35 bg-violet-500/15 text-violet-100"
                    : "border-white/[0.07] bg-white/[0.025] text-slate-400 hover:border-white/15 hover:text-slate-200",
                )}
              >
                {item.label}
                <span className={active ? "text-violet-300" : "text-slate-600"}>
                  {filterCounts[item.value]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="w-full lg:w-72">
          <Input
            type="search"
            aria-label="Search requirements to review"
            placeholder="Search title, code, or evidence…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            leadingIcon={<Search className="size-4" aria-hidden />}
            className="h-10"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <p>
          Showing <span className="font-medium text-slate-300">{filtered.length}</span> of{" "}
          {total} requirements · Pending items appear first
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
          {filtered.map((requirement) => (
            <ReviewItem
              key={requirement.id}
              requirement={requirement}
              projectId={project.id}
              linkedQuestions={project.questions.filter(
                (question) => question.requirementId === requirement.id,
              )}
              busy={busyDecisionFor(requirement.id)}
              onApprove={() => {
                void handleDecision(requirement, "approved");
              }}
              onRejectRequest={() => setRejectTarget(requirement)}
              onReopen={() => {
                void handleDecision(requirement, "pending");
              }}
              onEdit={() => setEditTarget(requirement)}
            />
          ))}
        </div>
      ) : filter === "unresolved" && unresolvedCount === 0 && !normalizedQuery ? (
        <EmptyState
          icon={CheckCircle2}
          title="No unresolved requirements"
          description="Every non-rejected requirement is either confirmed or has an explicit approval decision. Missing, unclear, and assumed items would appear here."
          compact
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Show all requirements
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={SearchX}
          title="No requirements match these filters"
          description="Try a different review status or search term. Every item is still available for review."
          compact
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-5 text-slate-500">
          Finished reviewing? Open the project brief to generate an audited summary of the
          approved scope.
        </p>
        <Link
          href={`${projectPath(project.id)}/brief`}
          className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-violet-300 transition hover:text-violet-200"
        >
          Go to project brief
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      {editTarget ? (
        <EditRequirementDialog
          key={editTarget.id}
          requirement={editTarget}
          projectId={project.id}
          onClose={() => setEditTarget(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        title="Reject this requirement?"
        description={
          rejectTarget
            ? `${rejectTarget.code} · ${rejectTarget.title} will stay in the record as rejected and will be left out of future briefs. You can reopen it later.`
            : ""
        }
        confirmLabel="Reject requirement"
        tone="danger"
        loading={rejecting}
        onConfirm={handleReject}
      />
    </div>
  );
}
