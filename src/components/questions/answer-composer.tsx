"use client";

import { useState } from "react";
import { Check, CircleHelp, Send, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import type { AnswerInput, AnswerStatus, Question } from "@/types";

interface AnswerComposerProps {
  question: Question;
  pendingAction: AnswerStatus | null;
  onSubmit: (input: AnswerInput) => void;
  onCancel?: () => void;
}

function initialValue(question: Question): string {
  const answer = question.answer?.trim() ?? "";
  if (!answer) return "";
  if (question.answerType === "boolean") {
    if (answer.toLowerCase().startsWith("yes")) return "Yes";
    if (answer.toLowerCase().startsWith("no")) return "No";
    return answer;
  }
  if (question.answerType === "single_choice") {
    const match = question.options.find(
      (option) => answer === option || answer.startsWith(option),
    );
    return match ?? answer;
  }
  return answer;
}

function initialSelection(question: Question): string[] {
  if (question.answerType !== "multi_choice" || !question.answer) return [];
  const lower = question.answer.toLowerCase();
  return question.options.filter((option) => lower.includes(option.toLowerCase()));
}

export function AnswerComposer({
  question,
  pendingAction,
  onSubmit,
  onCancel,
}: AnswerComposerProps) {
  const [value, setValue] = useState(() => initialValue(question));
  const [selected, setSelected] = useState<string[]>(() => initialSelection(question));
  const busy = pendingAction !== null;

  const choiceOptions =
    question.answerType === "boolean"
      ? question.options.length >= 2
        ? question.options
        : ["Yes", "No"]
      : question.options;

  const answerValue =
    question.answerType === "multi_choice" ? selected.join(", ") : value.trim();
  const canSubmit = answerValue.length > 0;

  function toggleSelected(option: string) {
    setSelected((current) =>
      current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option],
    );
  }

  const typeLabel =
    question.answerType === "text"
      ? "Free-text answer"
      : question.answerType === "boolean"
        ? "Choose one"
        : question.answerType === "single_choice"
          ? "Choose one"
          : "Select all that apply";

  return (
    <div className="mt-4 rounded-xl border border-violet-400/20 bg-violet-500/[0.045] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-200/90">
          {question.status === "open" ? "Your answer" : "Update answer"}
        </p>
        <span className="text-[10.5px] text-slate-500">{typeLabel}</span>
      </div>

      {question.answerType === "text" ? (
        <Textarea
          aria-label="Answer"
          rows={3}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Type the client’s answer in their own words…"
          disabled={busy}
          className="mt-3 min-h-[104px] bg-[#0a0c19]"
        />
      ) : null}

      {question.answerType === "single_choice" || question.answerType === "boolean" ? (
        <div
          role="group"
          aria-label="Answer options"
          className={cn(
            "mt-3 grid gap-2",
            question.answerType === "boolean" && "sm:grid-cols-2",
          )}
        >
          {choiceOptions.map((option) => {
            const active = value === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                disabled={busy}
                onClick={() => setValue(option)}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left text-[13px] leading-5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:opacity-60",
                  active
                    ? "border-violet-400/45 bg-violet-500/15 text-white"
                    : "border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-white/20 hover:bg-white/[0.05]",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition",
                    active
                      ? "border-violet-300 bg-violet-400 text-[#130a25]"
                      : "border-white/20",
                  )}
                  aria-hidden
                >
                  {active ? <Check className="size-2.5" strokeWidth={3} /> : null}
                </span>
                {option}
              </button>
            );
          })}
        </div>
      ) : null}

      {question.answerType === "multi_choice" ? (
        <div role="group" aria-label="Answer options" className="mt-3 grid gap-2 sm:grid-cols-2">
          {choiceOptions.map((option) => {
            const active = selected.includes(option);
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                disabled={busy}
                onClick={() => toggleSelected(option)}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left text-[13px] leading-5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:opacity-60",
                  active
                    ? "border-violet-400/45 bg-violet-500/15 text-white"
                    : "border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-white/20 hover:bg-white/[0.05]",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition",
                    active
                      ? "border-violet-300 bg-violet-400 text-[#130a25]"
                      : "border-white/20",
                  )}
                  aria-hidden
                >
                  {active ? <Check className="size-2.5" strokeWidth={3} /> : null}
                </span>
                {option}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          loading={pendingAction === "answered"}
          disabled={!canSubmit || (busy && pendingAction !== "answered")}
          onClick={() =>
            onSubmit({
              answerStatus: "answered",
              answer: answerValue,
            })
          }
          leftIcon={pendingAction === "answered" ? undefined : <Send className="size-3.5" aria-hidden />}
        >
          Submit answer
        </Button>
        <Button
          variant="secondary"
          size="sm"
          loading={pendingAction === "skipped"}
          disabled={busy && pendingAction !== "skipped"}
          onClick={() => onSubmit({ answerStatus: "skipped", answer: null })}
          leftIcon={pendingAction === "skipped" ? undefined : <SkipForward className="size-3.5" aria-hidden />}
        >
          Skip question
        </Button>
        <Button
          variant="ghost"
          size="sm"
          loading={pendingAction === "undecided"}
          disabled={busy && pendingAction !== "undecided"}
          onClick={() => onSubmit({ answerStatus: "undecided", answer: null })}
          leftIcon={pendingAction === "undecided" ? undefined : <CircleHelp className="size-3.5" aria-hidden />}
        >
          Mark as undecided
        </Button>
        {onCancel ? (
          <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>

      <p className="mt-2.5 text-[11px] leading-5 text-slate-500">
        {question.status === "open"
          ? "A submitted answer is validated by the AI Answer Validator. A clear answer updates any linked requirement and marks it for fresh review. An unclear or conflicting answer stays open and may add a follow-up question."
          : "Submitting a new answer runs the AI Answer Validator again. The linked requirement, if any, returns to pending review when the answer is accepted."}
      </p>
    </div>
  );
}
