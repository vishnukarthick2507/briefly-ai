import type { StructuredAiClient } from "@/lib/ai/ai-client";
import { answerValidationOutputSchema, type AnswerValidationOutput } from "@/lib/ai/schemas";
import { promptData, SHARED_RULES } from "@/lib/ai/agents/shared";

/** Agent 5: Answer Validation Agent. */
export const answerValidationAgent = {
  stage: "answer_validator",
  system: `${SHARED_RULES} Your role: Answer Validation Agent. Compare a client's answer with the question, linked requirements, and earlier answers.
- accepted: clear, complete, consistent.
- needs_clarification: too vague or incomplete to update requirements.
- conflict: contradicts an earlier answer or an already approved requirement; describe the conflict and ask the client to resolve it.
- undecided: skipped or marked undecided.
Never silently overwrite an approved requirement. If an answer would change an approved requirement, return validationStatus "conflict" with a followUpQuestion. Propose requirementUpdates only for requirements the answer truly justifies; keep the original answer intact. New features introduced by the answer may be proposed as newRequirements with sourceType client_answer and evidence quoting the answer.`,
  async run(
    client: StructuredAiClient,
    input: {
      question: string;
      answerStatus: string;
      answer: string | null;
      projectContext?: string;
      linkedRequirement: Record<string, unknown> | null;
      relatedRequirements: Array<Record<string, unknown>>;
      previousAnswers: Array<{ question: string; answer: string }>;
    },
  ): Promise<AnswerValidationOutput> {
    const prompt = [
      ...(input.projectContext
        ? [promptData("project_context", input.projectContext, 4000)]
        : []),
      promptData("question", input.question, 600),
      promptData("answer_status", input.answerStatus, 40),
      promptData("client_answer", input.answer ?? "(no answer given)", 3000),
      promptData("linked_requirement_json", JSON.stringify(input.linkedRequirement ?? null), 2000),
      promptData("related_requirements_json", JSON.stringify(input.relatedRequirements), 6000),
      promptData(
        "previous_answers_json",
        JSON.stringify(input.previousAnswers.slice(0, 30)),
        6000,
      ),
      'Return JSON: { "interpretation", "validationStatus": "accepted|needs_clarification|conflict|undecided", "validationNotes", "contradictions": [{ "description", "requirementCode" }], "requirementUpdates": [{ "requirementCode", "proposedStatus": "confirmed|unclear|assumption|missing", "proposedDescription": string|null, "evidence", "rationale" }], "newRequirements": [{ "title", "description", "category": "functional|non_functional|business|constraint|integration|security|performance|usability|other", "priority": "high|medium|low", "evidence" }], "followUpQuestion": { "question", "reason", "priority", "answerType": "text|single_choice|multi_choice|boolean", "options" } | null }.',
    ].join("\n\n");
    const result = await client.generateJson(
      { stage: this.stage, system: this.system, prompt },
      answerValidationOutputSchema,
    );
    return result.data;
  },
};
