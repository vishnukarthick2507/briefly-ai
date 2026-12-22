import type { StructuredAiClient } from "@/lib/ai/ai-client";
import { analyzerOutputSchema, type AnalyzerOutput } from "@/lib/ai/schemas";
import { promptData, SHARED_RULES } from "@/lib/ai/agents/shared";

export interface AnalyzerInput {
  title: string;
  description: string;
  industry: string;
  initialIdea: string;
  businessDomain?: string | null;
  targetAudience?: string | null;
  expectedOutcome?: string | null;
  budget?: string | null;
  timeline?: string | null;
  constraints?: string | null;
}

/** Agent 1: Requirement Analyzer. Extracts only what the client stated. */
export const requirementAnalyzerAgent = {
  stage: "requirement_analyzer",
  system: `${SHARED_RULES} Your role: Requirement Analyzer. Extract every stated need, role, integration, constraint, data item, workflow, exclusion and explicit unknown from the client input. Use short stable tempIds like R1, R2. Do not classify confidence in the client's favour: mark inferred items as sourceType ai_inference.`,
  async run(client: StructuredAiClient, input: AnalyzerInput): Promise<AnalyzerOutput> {
    const prompt = [
      promptData("project_title", input.title, 200),
      promptData("industry", input.industry, 100),
      promptData("short_description", input.description, 800),
      promptData("initial_client_idea", input.initialIdea, 8000),
      promptData("business_domain", input.businessDomain ?? "(not provided)", 400),
      promptData("target_audience", input.targetAudience ?? "(not provided)", 800),
      promptData("expected_outcome", input.expectedOutcome ?? "(not provided)", 1200),
      promptData("budget", input.budget ?? "(not provided)", 200),
      promptData("timeline", input.timeline ?? "(not provided)", 200),
      promptData("additional_constraints", input.constraints ?? "(not provided)", 1500),
      "Return one JSON object with exactly these keys: requirements, userRoles, integrations, constraints, dataRequirements, userWorkflows, explicitExclusions, unknowns, targetUsers, businessObjective, problemStatement.",
      "Types: requirements is an array of objects. Every other array (userRoles, integrations, constraints, dataRequirements, userWorkflows, explicitExclusions, unknowns, targetUsers) is an array of plain strings only, never objects. businessObjective and problemStatement are plain strings.",
      "Each requirement: { tempId, title, description, category: functional|non_functional|business|constraint|integration|security|performance|usability|other, priority: high|medium|low, evidence, sourceType: initial_input|ai_inference, confidence: 0-1 }.",
      "If the client did not state something that a developer would need, put it in unknowns[] instead of inventing a requirement.",
    ].join("\n\n");
    const result = await client.generateJson(
      { stage: this.stage, system: this.system, prompt },
      analyzerOutputSchema,
    );
    return result.data;
  },
};
