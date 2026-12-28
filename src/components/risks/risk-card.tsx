"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileQuestion,
  GitCompare,
  Lightbulb,
  Link2,
  Plug,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { GAP_KIND_META, SEVERITY_META } from "@/lib/status";
import { projectPath } from "@/lib/project-links";
import { cn } from "@/lib/utils";
import type { GapItem, GapKind, Requirement } from "@/types";
import type { LucideIcon } from "lucide-react";

const KIND_ICONS: Record<GapKind, LucideIcon> = {
  missing_information: FileQuestion,
  ambiguity: ShieldAlert,
  contradiction: GitCompare,
  dependency: Plug,
  risk: AlertTriangle,
};

const KIND_ICON_CLASSES: Record<GapKind, string> = {
  missing_information: "border-rose-400/20 bg-rose-500/10 text-rose-200",
  ambiguity: "border-amber-400/20 bg-amber-500/10 text-amber-200",
  contradiction: "border-violet-400/20 bg-violet-500/10 text-violet-200",
  dependency: "border-sky-400/20 bg-sky-500/10 text-sky-200",
  risk: "border-rose-400/20 bg-rose-500/10 text-rose-200",
};

interface RiskCardProps {
  gap: GapItem;
  projectId: string;
  linkedRequirements: Requirement[];
  hasOpenQuestion: boolean;
  defaultOpen?: boolean;
}

export function RiskCard({
  gap,
  projectId,
  linkedRequirements,
  hasOpenQuestion,
  defaultOpen = false,
}: RiskCardProps) {
  const [expanded, setExpanded] = useState(defaultOpen);
  const kindMeta = GAP_KIND_META[gap.kind];
  const severity = SEVERITY_META[gap.severity];
  const Icon = KIND_ICONS[gap.kind];
  const open = gap.status === "open";

  return (
    <article
      className={cn(
        "rounded-2xl border p-5 shadow-[0_18px_50px_-35px_rgba(0,0,0,0.9)] transition",
        open
          ? "border-white/[0.07] bg-[#0d1020] hover:border-white/[0.11]"
          : "border-white/[0.055] bg-[#0b0e1c]",
      )}
    >
      <div className="flex gap-3.5">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl border",
            KIND_ICON_CLASSES[gap.kind],
          )}
        >
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={kindMeta.tone}>{kindMeta.label}</Badge>
            <Badge tone={severity.tone} dot>
              {severity.label} severity
            </Badge>
            <Badge tone={open ? "amber" : "green"} icon={
              open ? undefined : <CheckCircle2 className="size-3" aria-hidden />
            }>
              {open ? "Open" : "Addressed"}
            </Badge>
          </div>
          <h3 className="mt-3 text-pretty text-[16px] font-semibold leading-6 tracking-tight text-white">
            {gap.title}
          </h3>
          <p className="mt-1.5 max-w-4xl text-sm leading-6 text-slate-400">
            {gap.description}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={`gap-details-${gap.id}`}
          className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
        >
          <ChevronDown
            className={cn("size-4 transition-transform duration-200", expanded && "rotate-180")}
            aria-hidden
          />
          {expanded ? "Hide impact & resolution" : "View impact & resolution"}
        </button>

        {open && hasOpenQuestion ? (
          <Link
            href={`${projectPath(projectId)}/questions`}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -mr-2 text-xs font-medium text-violet-300/90 transition hover:bg-violet-500/10 hover:text-violet-200"
          >
            Answer related question
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : null}
      </div>

      {expanded ? (
        <div
          id={`gap-details-${gap.id}`}
          className="fade-up mt-4 space-y-3 border-t border-white/[0.06] pt-4"
        >
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.022] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                <AlertTriangle className="size-3.5 text-amber-300/80" aria-hidden />
                Potential impact
              </div>
              <p className="mt-2.5 text-[13px] leading-6 text-slate-300">{gap.impact}</p>
            </div>
            <div
              className={cn(
                "rounded-xl border p-4",
                open
                  ? "border-violet-400/20 bg-violet-500/[0.065]"
                  : "border-emerald-400/15 bg-emerald-500/[0.05]",
              )}
            >
              <div
                className={cn(
                  "flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.15em]",
                  open ? "text-violet-200/90" : "text-emerald-200/90",
                )}
              >
                <Lightbulb className="size-3.5" aria-hidden />
                {open ? "Suggested resolution" : "How it was resolved"}
              </div>
              <p className="mt-2.5 text-[13px] leading-6 text-slate-200">{gap.resolution}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.055] bg-white/[0.018] px-4 py-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <Link2 className="size-3.5" aria-hidden />
              Related requirements
            </span>
            {linkedRequirements.length > 0 ? (
              linkedRequirements.map((requirement) => (
                <Link
                  key={requirement.id}
                  href={`${projectPath(projectId)}/requirements`}
                  className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-violet-400/30 hover:text-violet-200"
                >
                  <span className="font-mono text-violet-300/80">{requirement.code}</span> ·{" "}
                  {requirement.title}
                </Link>
              ))
            ) : (
              <span className="text-[11px] text-slate-500">
                No single requirement is linked. The gap came from the initial idea as a whole.
              </span>
            )}
          </div>
        </div>
      ) : null}
    </article>
  );
}
