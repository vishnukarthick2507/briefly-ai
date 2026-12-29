"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import {
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  CircleHelp,
  FileSearch,
  FileText,
  FolderPlus,
  History,
  Pencil,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ProjectMissing } from "@/components/projects/project-missing";
import { ProjectError } from "@/components/projects/project-error";
import { isDemoMode } from "@/lib/config";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useProject } from "@/lib/hooks/use-project";
import { cn, formatLongDate } from "@/lib/utils";
import type { ActivityEvent, ActivityType } from "@/types";

type FilterValue = "all" | "answers" | "review" | "brief" | "project";

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: "all", label: "All activity" },
  { value: "answers", label: "Answers" },
  { value: "review", label: "Review" },
  { value: "brief", label: "Briefs" },
  { value: "project", label: "Project" },
];

interface EventMeta {
  category: Exclude<FilterValue, "all">;
  icon: LucideIcon;
  iconClass: string;
}

const EVENT_META: Record<ActivityType, EventMeta> = {
  project_created: {
    category: "project",
    icon: FolderPlus,
    iconClass: "border-violet-400/20 bg-violet-500/10 text-violet-200",
  },
  analysis_completed: {
    category: "project",
    icon: FileSearch,
    iconClass: "border-sky-400/20 bg-sky-500/10 text-sky-200",
  },
  answer_submitted: {
    category: "answers",
    icon: CheckCircle2,
    iconClass: "border-emerald-400/20 bg-emerald-500/10 text-emerald-200",
  },
  question_skipped: {
    category: "answers",
    icon: SkipForward,
    iconClass: "border-white/10 bg-white/[0.045] text-slate-300",
  },
  question_undecided: {
    category: "answers",
    icon: CircleHelp,
    iconClass: "border-amber-400/20 bg-amber-500/10 text-amber-200",
  },
  requirement_approved: {
    category: "review",
    icon: BadgeCheck,
    iconClass: "border-emerald-400/20 bg-emerald-500/10 text-emerald-200",
  },
  requirement_rejected: {
    category: "review",
    icon: XCircle,
    iconClass: "border-rose-400/20 bg-rose-500/10 text-rose-200",
  },
  requirement_reopened: {
    category: "review",
    icon: RotateCcw,
    iconClass: "border-amber-400/20 bg-amber-500/10 text-amber-200",
  },
  requirement_edited: {
    category: "review",
    icon: Pencil,
    iconClass: "border-sky-400/20 bg-sky-500/10 text-sky-200",
  },
  brief_generated: {
    category: "brief",
    icon: FileText,
    iconClass: "border-violet-400/20 bg-violet-500/10 text-violet-200",
  },
  brief_audited: {
    category: "brief",
    icon: ShieldCheck,
    iconClass: "border-emerald-400/20 bg-emerald-500/10 text-emerald-200",
  },
  brief_submitted: {
    category: "brief",
    icon: FileText,
    iconClass: "border-sky-400/20 bg-sky-500/10 text-sky-200",
  },
  clarification_requested: {
    category: "answers",
    icon: CircleHelp,
    iconClass: "border-amber-400/20 bg-amber-500/10 text-amber-200",
  },
  clarification_responded: {
    category: "answers",
    icon: CheckCircle2,
    iconClass: "border-emerald-400/20 bg-emerald-500/10 text-emerald-200",
  },
  handover_accepted: {
    category: "review",
    icon: BadgeCheck,
    iconClass: "border-emerald-400/20 bg-emerald-500/10 text-emerald-200",
  },
  handover_rejected: {
    category: "review",
    icon: XCircle,
    iconClass: "border-rose-400/20 bg-rose-500/10 text-rose-200",
  },
  developer_assigned: {
    category: "project",
    icon: FolderPlus,
    iconClass: "border-violet-400/20 bg-violet-500/10 text-violet-200",
  },
  status_changed: {
    category: "project",
    icon: History,
    iconClass: "border-slate-400/20 bg-slate-500/10 text-slate-200",
  },
  member_invited: {
    category: "project",
    icon: FolderPlus,
    iconClass: "border-sky-400/20 bg-sky-500/10 text-sky-200",
  },
  member_removed: {
    category: "project",
    icon: XCircle,
    iconClass: "border-rose-400/20 bg-rose-500/10 text-rose-200",
  },
};

const CATEGORY_LABELS: Record<Exclude<FilterValue, "all">, string> = {
  answers: "Answer",
  review: "Review",
  brief: "Brief",
  project: "Project",
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(date);
}

function matchesFilter(event: ActivityEvent, filter: FilterValue): boolean {
  if (filter === "all") return true;
  return EVENT_META[event.type as ActivityType]?.category === filter;
}

export function ActivityView() {
  const params = useParams<{ id: string }>();
  const { project, ready, error, reload } = useProject(params.id);
  const [filter, setFilter] = useState<FilterValue>("all");

  if (!ready) return <PageSkeleton />;
  if (error) return <ProjectError error={error} onRetry={reload} />;
  if (!project) return <ProjectMissing />;

  const events = [...project.activity].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const counts: Record<FilterValue, number> = {
    all: events.length,
    answers: events.filter((event) => matchesFilter(event, "answers")).length,
    review: events.filter((event) => matchesFilter(event, "review")).length,
    brief: events.filter((event) => matchesFilter(event, "brief")).length,
    project: events.filter((event) => matchesFilter(event, "project")).length,
  };

  const filtered = events.filter((event) => matchesFilter(event, filter));
  const groups = new Map<string, ActivityEvent[]>();
  for (const event of filtered) {
    const key = formatLongDate(event.createdAt);
    const group = groups.get(key);
    if (group) group.push(event);
    else groups.set(key, [event]);
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="Audit trail"
        title="Project activity"
        description="A chronological record of analysis, client answers, review decisions, and brief generation. Newest events appear first."
        action={
          <Badge tone="neutral" className="hidden sm:inline-flex">
            {events.length} events
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Client answers", count: counts.answers, icon: CheckCircle2, iconClass: "text-emerald-300" },
          { label: "Review decisions", count: counts.review, icon: BadgeCheck, iconClass: "text-violet-300" },
          { label: "Brief versions", count: counts.brief, icon: FileText, iconClass: "text-sky-300" },
          { label: "Project events", count: counts.project, icon: Sparkles, iconClass: "text-amber-300" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-slate-400">{item.label}</p>
                <Icon className={cn("size-4", item.iconClass)} aria-hidden />
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-white">
                {item.count}
              </p>
            </Card>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                  {counts[item.value]}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-slate-500">
          Showing <span className="font-medium text-slate-300">{filtered.length}</span> of{" "}
          {events.length} events
        </p>
      </div>

      {filtered.length > 0 ? (
        <div className="space-y-5">
          {Array.from(groups.entries()).map(([dateLabel, groupEvents]) => (
            <Card key={dateLabel} className="overflow-hidden">
              <div className="flex items-center gap-2.5 border-b border-white/[0.06] bg-white/[0.018] px-5 py-3.5">
                <CalendarDays className="size-4 text-violet-300/80" aria-hidden />
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
                  {dateLabel}
                </h2>
                <span className="ml-auto text-[11px] text-slate-600">
                  {groupEvents.length} {groupEvents.length === 1 ? "event" : "events"}
                </span>
              </div>
              <ol className="px-5 py-2">
                {groupEvents.map((event) => {
                  const meta = EVENT_META[event.type as ActivityType] ?? EVENT_META.project_created;
                  const Icon = meta.icon;
                  return (
                    <li
                      key={event.id}
                      className="relative flex gap-4 py-4 [&:not(:last-child)]:border-b [&:not(:last-child)]:border-white/[0.055]"
                    >
                      <span
                        className={cn(
                          "relative z-10 flex size-9 shrink-0 items-center justify-center rounded-xl border",
                          meta.iconClass,
                        )}
                      >
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13.5px] font-medium leading-5 text-slate-100">
                            {event.title}
                          </p>
                          <span className="rounded-full border border-white/[0.06] bg-white/[0.025] px-2 py-0.5 text-[10px] text-slate-500">
                            {CATEGORY_LABELS[meta.category]}
                          </span>
                          <span className="ml-auto shrink-0 font-mono text-[10.5px] text-slate-600">
                            {formatTime(event.createdAt)} UTC
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-5 text-slate-400">{event.detail}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={History}
          title="No activity in this filter"
          description="Try another category to see earlier project events, client answers, review decisions, or generated briefs."
          compact
          action={
            <Button variant="secondary" onClick={() => setFilter("all")}>
              Show all activity
            </Button>
          }
        />
      )}

      <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4 text-[11px] leading-5 text-slate-500">
        <History className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
        <p>
          <span className="font-medium text-slate-300">Audit trail:</span>{" "}
          {isDemoMode
            ? "these events are part of the browser-only demo data. They are kept across page reloads in this browser and cleared when you reset the demo workspace. No events are sent to a server."
            : "these events are saved on the server and limited by project access rules."}
        </p>
      </div>
    </div>
  );
}
