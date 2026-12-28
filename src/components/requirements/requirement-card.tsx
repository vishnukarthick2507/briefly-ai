"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  MessageCircleQuestion,
  Quote,
  ShieldCheck,
} from "lucide-react";
import {
  ApprovalStatusBadge,
  RequirementStatusBadge,
} from "@/components/requirements/requirement-badges";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  PRIORITY_META,
  QUESTION_STATUS_META,
  REQUIREMENT_CATEGORY_LABELS,
  REQUIREMENT_STATUS_META,
  SOURCE_TYPE_LABELS,
} from "@/lib/status";
import { projectPath } from "@/lib/project-links";
import { cn, formatDate } from "@/lib/utils";
import type { Question, Requirement } from "@/types";

interface RequirementCardProps {
  requirement: Requirement;
  projectId: string;
  linkedQuestions: Question[];
}

export function RequirementCard({
  requirement,
  projectId,
  linkedQuestions,
}: RequirementCardProps) {
  const [expanded, setExpanded] = useState(false);
  const priority = PRIORITY_META[requirement.priority];
  const statusMeta = REQUIREMENT_STATUS_META[requirement.status];

  return (
    <article className="rounded-2xl border border-white/[0.07] bg-[#0d1020] p-5 shadow-[0_18px_50px_-35px_rgba(0,0,0,0.9)] transition duration-200 hover:border-white/[0.11]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] font-medium tracking-wide text-violet-300/85">
          {requirement.code}
        </span>
        <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[10.5px] font-medium leading-none text-slate-400">
          {REQUIREMENT_CATEGORY_LABELS[requirement.category]}
        </span>
        <Badge tone={priority.tone}>{priority.label} priority</Badge>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <RequirementStatusBadge status={requirement.status} />
          <ApprovalStatusBadge status={requirement.approvalStatus} />
        </div>
      </div>

      <h3 className="mt-3 text-[16px] font-semibold leading-6 tracking-tight text-white">
        {requirement.title}
      </h3>
      <p className="mt-1.5 max-w-4xl text-sm leading-6 text-slate-400">
        {requirement.description}
      </p>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={`requirement-details-${requirement.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
        >
          <ChevronDown
            className={cn("size-4 transition-transform duration-200", expanded && "rotate-180")}
            aria-hidden
          />
          {expanded ? "Hide evidence & links" : "Evidence & links"}
        </button>
        <Link
          href={`${projectPath(projectId)}/review`}
          className={buttonStyles("ghost", "sm", "-mr-2 text-slate-300")}
        >
          Open in review
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      {expanded ? (
        <div
          id={`requirement-details-${requirement.id}`}
          className="fade-up mt-4 grid gap-4 border-t border-white/[0.06] pt-4 lg:grid-cols-[1.15fr_0.85fr]"
        >
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.022] p-4">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              <Quote className="size-3.5 text-violet-300/80" aria-hidden />
              Evidence
            </div>
            <p className="mt-2.5 text-sm leading-6 text-slate-200">
              “{requirement.evidence}”
            </p>
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <Badge tone="sky">{SOURCE_TYPE_LABELS[requirement.sourceType]}</Badge>
              <span className="text-[11px] text-slate-500">Updated {formatDate(requirement.updatedAt)}</span>
            </div>
            <p className="mt-3 flex items-start gap-2 border-t border-white/[0.06] pt-3 text-[11px] leading-5 text-slate-500">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
              {statusMeta.description}
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.022] p-4">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              <MessageCircleQuestion className="size-3.5 text-violet-300/80" aria-hidden />
              Linked questions
            </div>
            {linkedQuestions.length > 0 ? (
              <div className="mt-3 space-y-2">
                {linkedQuestions.map((question) => {
                  const status = QUESTION_STATUS_META[question.status];
                  return (
                    <Link
                      key={question.id}
                      href={`${projectPath(projectId)}/questions`}
                      className="group block rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 transition hover:border-violet-400/25 hover:bg-white/[0.04]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs leading-5 text-slate-300">
                          {question.question}
                        </span>
                        <Badge tone={status.tone} className="shrink-0">
                          {status.label}
                        </Badge>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2.5 text-xs leading-5 text-slate-500">
                No clarification question is linked to this requirement. It can still be
                approved, edited, or rejected in review.
              </p>
            )}
            <div className="mt-3 border-t border-white/[0.06] pt-3 text-[11px] leading-5 text-slate-500">
              Approval status:{" "}
              <span className="font-medium text-slate-300">
                {requirement.approvalStatus === "pending"
                  ? "waiting for a human review decision."
                  : requirement.approvalStatus === "approved"
                    ? "approved for scope by a reviewer."
                    : requirement.approvalStatus === "rejected"
                      ? "rejected and excluded from the brief."
                      : "not required."}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}
