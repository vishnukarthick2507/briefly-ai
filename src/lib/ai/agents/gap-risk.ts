import type { StructuredAiClient } from "@/lib/ai/ai-client";
import { gapRiskOutputSchema, type GapRiskOutput } from "@/lib/ai/schemas";
import { promptData, SHARED_RULES } from "@/lib/ai/agents/shared";

/** Agent 3: Gap and Risk Agent. */
export const gapRiskAgent = {
  stage: "gap_risk",
  system: `${SHARED_RULES} Your role: Gap and Risk Agent. Identify missing information, ambiguities, contradictions (only when two statements truly conflict), dependencies, and operational/security/scope/timeline risks. Every risk is analysis, not a client statement. Each item needs severity (critical|high|medium|low), impact, a recommended next action, and related requirement tempIds.`,
  async run(
    client: StructuredAiClient,
    input: { clientInput: string; requirements: Array<Record<string, unknown>> },
  ): Promise<GapRiskOutput> {
    const prompt = [
      promptData("project_context", input.clientInput, 8000),
      promptData("requirements_json", JSON.stringify(input.requirements), 8000),
      'Return JSON: { "gaps": [{ "kind": "missing_information|ambiguity|contradiction|dependency|risk", "title", "description", "severity": "critical|high|medium|low", "impact", "resolution", "relatedTempIds": [] }] }.',
    ].join("\n\n");
    const result = await client.generateJson(
      { stage: this.stage, system: this.system, prompt },
      gapRiskOutputSchema,
    );
    return result.data;
  },
};
