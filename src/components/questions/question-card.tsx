"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  Lightbulb,
  Link2,
  Pencil,
  SkipForward,
} from "lucide-react";
import { AnswerComposer } from "@/components/questions/answer-composer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useProjects } from "@/lib/providers/project-provider";
import {
  PRIORITY_META,
  QUESTION_STATUS_META,
  VALIDATION_STATUS_META,
} from "@/lib/status";
import { projectPath } from "@/lib/project-links";
import { cn, formatDateTime } from "@/lib/utils";
import type {
  AnswerInput,
  AnswerStatus,
  Question,
  Requirement,
} from "@/types";

interface QuestionCardProps {
  question: Question;
  projectId: string;
  requirement: Requirement | undefined;
}

export function QuestionCard({
  question,
  projectId,
  requirement,
}: QuestionCardProps) {
  const { answerQuestion } = useProjects();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [pendingAction, setPendingAction] = useState<AnswerStatus | null>(null);

  const showComposer = question.status === "open" || editing;
  const priority = PRIORITY_META[question.priority];
  const statusMeta = QUESTION_STATUS_META[question.status];
  const validationMeta = question.validationStatus
    ? VALIDATION_STATUS_META[question.validationStatus]
    : null;

  async function handleAnswer(input: AnswerInput) {
    setPendingAction(input.answerStatus);
    try {
      const updated = await answerQuestion(projectId, question.id, input);
      setEditing(false);
      const updatedQuestion = updated.questions.find((item) => item.id === question.id);
      const validationStatus = updatedQuestion?.validationStatus ?? null;
      if (input.answerStatus === "answered") {
        if (validationStatus === "conflict") {
          toast({
            title: "Conflict flagged",
            description:
              "The answer conflicts with an earlier decision. No requirement was overwritten. A follow-up question was added to resolve it.",
            variant: "info",
          });
        } else if (validationStatus === "needs_clarification") {
          toast({
            title: "More detail needed",
            description:
              "The answer was too unclear to update scope. A follow-up question was added. The requirement was not confirmed.",
            variant: "info",
          });
        } else {
          toast({
            title: "Answer validated",
            description: requirement
              ? `${requirement.code} is now confirmed from the client answer and marked for review. Any linked gaps were marked addressed.`
              : "The client answer was recorded and validated against the question.",
            variant: "success",
          });
        }
      } else if (input.answerStatus === "skipped") {
        toast({
          title: "Question skipped",
          description:
            "It stays visible as unresolved in the risk report and the project brief.",
          variant: "info",
        });
      } else {
        toast({
          title: "Marked as undecided",
          description:
            "The project brief will list this question as unresolved until the client decides.",
          variant: "info",
        });
      }
    } catch (error) {
      toast({
        title: "Answer not saved",
        description:
          error instanceof Error ? error.message : "Please try again in a moment.",
        variant: "error",
      });
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <article
      id={`question-${question.id}`}
      className={cn(
        "scroll-mt-24 rounded-2xl border p-5 shadow-[0_18px_50px_-35px_rgba(0,0,0,0.9)] transition",
        question.status === "open"
          ? "border-white/[0.08] bg-[#0d1020]"
          : "border-white/[0.06] bg-[#0c0f1e]",
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={priority.tone}>{priority.label} priority</Badge>
        <Badge tone={statusMeta.tone} dot>
          {statusMeta.label}
        </Badge>
        {question.status === "answered" && validationMeta ? (
          <Badge tone={validationMeta.tone}>{validationMeta.label}</Badge>
        ) : null}
        {requirement ? (
          <Link
            href={`${projectPath(projectId)}/requirements`}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 font-mono text-[10.5px] text-violet-300/85 transition hover:border-violet-400/25 hover:text-violet-200"
          >
            <Link2 className="size-3" aria-hidden />
            {requirement.code}
          </Link>
        ) : null}
      </div>

      <h3 className="mt-3.5 text-pretty text-[16.5px] font-semibold leading-6 tracking-tight text-white">
        {question.question}
      </h3>

      <div className="mt-3 flex gap-2.5 rounded-xl border border-white/[0.055] bg-white/[0.02] p-3.5">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-300/90" aria-hidden />
        <div className="min-w-0">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Why this matters
          </p>
          <p className="mt-1 text-[13px] leading-5 text-slate-300">{question.reason}</p>
        </div>
      </div>

      {requirement ? (
        <p className="mt-2.5 text-[11px] leading-5 text-slate-500">
          Linked requirement:{" "}
          <Link
            href={`${projectPath(projectId)}/requirements`}
            className="font-medium text-slate-300 underline decoration-white/15 underline-offset-4 transition hover:text-violet-200"
          >
            {requirement.code} · {requirement.title}
          </Link>{" "}
          <span className="text-slate-600">
            ({requirement.status} classification, {requirement.approvalStatus.replace("_", " ")})
          </span>
        </p>
      ) : (
        <p className="mt-2.5 text-[11px] leading-5 text-slate-500">
          This question is not linked to a single requirement. Its answer will still be kept
          with the project record.
        </p>
      )}

      {question.status === "answered" && !editing ? (
        <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.065] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/90">
              <CheckCircle2 className="size-4" aria-hidden />
              Client answer
            </span>
            {question.answeredAt ? (
              <span className="text-[10.5px] text-emerald-100/50">
                {formatDateTime(question.answeredAt)}
              </span>
            ) : null}
          </div>
          <p className="mt-2.5 whitespace-pre-line text-sm leading-6 text-emerald-50/95">
            {question.answer}
          </p>
          {question.validationNotes ? (
            <p className="mt-3 border-t border-emerald-400/15 pt-3 text-xs leading-5 text-emerald-100/65">
              <span className="font-medium text-emerald-100/85">Validation note:</span>{" "}
              {question.validationNotes}
            </p>
          ) : null}
        </div>
      ) : null}

      {!showComposer &&
      (question.status === "skipped" || question.status === "undecided") ? (
        <div
          className={cn(
            "mt-4 rounded-xl border p-4",
            question.status === "skipped"
              ? "border-white/[0.08] bg-white/[0.025]"
              : "border-amber-400/20 bg-amber-500/[0.06]",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">
              {question.status === "skipped" ? (
                <SkipForward className="size-4 text-slate-400" aria-hidden />
              ) : (
                <CircleHelp className="size-4 text-amber-300" aria-hidden />
              )}
              {question.status === "skipped"
                ? "Skipped by the client"
                : "Client is undecided"}
            </span>
            {question.answeredAt ? (
              <span className="text-[10.5px] text-slate-500">
                {formatDateTime(question.answeredAt)}
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-[13px] leading-6 text-slate-300">
            This question is still unresolved. It stays visible in the project brief and
            in the gap report until the client gives an answer.
          </p>
          {question.validationNotes ? (
            <p className="mt-2.5 border-t border-white/[0.07] pt-2.5 text-xs leading-5 text-slate-500">
              {question.validationNotes}
            </p>
          ) : null}
        </div>
      ) : null}

      {showComposer ? (
        <AnswerComposer
          key={`${question.id}-${editing ? "edit" : "open"}`}
          question={question}
          pendingAction={pendingAction}
          onSubmit={(input) => {
            void handleAnswer(input);
          }}
          onCancel={
            question.status !== "open" ? () => setEditing(false) : undefined
          }
        />
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            {question.status === "answered"
              ? "A validated answer is stored with this question."
              : "No final answer has been recorded yet."}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditing(true)}
            leftIcon={
              question.status === "answered" ? (
                <Pencil className="size-3.5" aria-hidden />
              ) : (
                <ArrowRight className="size-3.5" aria-hidden />
              )
            }
          >
            {question.status === "answered" ? "Edit answer" : "Answer instead"}
          </Button>
        </div>
      )}
    </article>
  );
}
