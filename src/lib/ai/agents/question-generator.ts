import type { StructuredAiClient } from "@/lib/ai/ai-client";
import type { ClassifierOutput, GapRiskOutput, QuestionOutput } from "@/lib/ai/schemas";
import { questionOutputSchema } from "@/lib/ai/schemas";
import { promptData, SHARED_RULES } from "@/lib/ai/agents/shared";

/** Agent 4: Clarification Question Generator. */
export const questionGeneratorAgent = {
  stage: "question_generator",
  system: `${SHARED_RULES} Your role: Clarification Question Generator. Write short, plain-language questions for unresolved requirements and gaps. Ask one decision per question. Prioritise scope, cost, security, and architecture decisions. Avoid duplicate questions. Every question must include why the information is needed. answerType is text, single_choice, multi_choice, or boolean; include 2-5 options for choice types.`,
  async run(
    client: StructuredAiClient,
    input: {
      clientInput: string;
      requirements: Array<Record<string, unknown>>;
      classifications: ClassifierOutput;
      gaps: GapRiskOutput;
    },
  ): Promise<QuestionOutput> {
    const prompt = [
      promptData("project_context", input.clientInput, 8000),
      promptData("requirements_json", JSON.stringify(input.requirements), 7000),
      promptData("classifications_json", JSON.stringify(input.classifications), 3000),
      promptData("gaps_json", JSON.stringify(input.gaps), 4000),
      'Return JSON: { "questions": [{ "question", "reason", "priority": "high|medium|low", "answerType": "text|single_choice|multi_choice|boolean", "options": [], "relatedTempIds": [] }] }.',
    ].join("\n\n");
    const result = await client.generateJson(
      { stage: this.stage, system: this.system, prompt },
      questionOutputSchema,
    );
    return result.data;
  },
};
