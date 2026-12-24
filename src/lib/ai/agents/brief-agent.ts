import type { StructuredAiClient } from "@/lib/ai/ai-client";
import { briefGenerationOutputSchema, type BriefGenerationOutput } from "@/lib/ai/schemas";
import { promptData, SHARED_RULES } from "@/lib/ai/agents/shared";

/** Agent 6: Brief Generation and Audit Agent (one batched model call). */
export const briefAuditAgent = {
  stage: "brief_generation_audit",
  system: `${SHARED_RULES} Your role: Brief Generation and Audit Agent. Build a development-ready brief strictly from the supplied project evidence. Every statement must come from the provided requirements, answers, gaps, or context. Do not present assumptions or unresolved items as agreed facts; label them. Then audit your own draft: list missing sections, unsupported claims, and concrete recommendations. Never mark the brief approved.`,
  async run(
    client: StructuredAiClient,
    input: {
      project: Record<string, unknown>;
      requirements: Array<Record<string, unknown>>;
      questions: Array<Record<string, unknown>>;
      gaps: Array<Record<string, unknown>>;
      previousBriefSummary?: string | null;
    },
  ): Promise<BriefGenerationOutput> {
    const prompt = [
      promptData("project_json", JSON.stringify(input.project), 5000),
      promptData("requirements_json", JSON.stringify(input.requirements), 12000),
      promptData("questions_json", JSON.stringify(input.questions), 8000),
      promptData("gaps_json", JSON.stringify(input.gaps), 6000),
      promptData("previous_version_summary", input.previousBriefSummary ?? "(first version)", 2500),
      "Return JSON: { \"brief\": { \"projectOverview\", \"businessProblem\", \"objectives\": [], \"targetUsers\": [], \"userRoles\": [], \"userWorkflows\": [], \"technicalRequirements\": [], \"integrationRequirements\": [], \"dataRequirements\": [], \"constraints\": [], \"dependencies\": [], \"scope\": [], \"outOfScope\": [], \"risks\": [{ \"title\", \"description\", \"severity\" }], \"acceptanceCriteria\": [], \"openQuestions\": [] }, \"audit\": { \"missingSections\": [], \"unsupportedClaims\": [], \"recommendations\": [], \"summary\" } }.",
      "Requirements marked rejected are out of scope. Requirements marked assumption must be described as assumptions, not confirmed facts. Keep each array item short and specific.",
    ].join("\n\n");
    const result = await client.generateJson(
      { stage: this.stage, system: this.system, prompt, maxOutputTokens: 8192 },
      briefGenerationOutputSchema,
    );
    return result.data;
  },
};
