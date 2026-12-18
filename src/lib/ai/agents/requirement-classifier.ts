import type { StructuredAiClient } from "@/lib/ai/ai-client";
import {
  classifierOutputSchema,
  type AnalyzerOutput,
  type ClassifierOutput,
} from "@/lib/ai/schemas";
import { promptData, SHARED_RULES } from "@/lib/ai/agents/shared";

/** Agent 2: Requirement Classifier. Classification is separate from approval. */
export const requirementClassifierAgent = {
  stage: "requirement_classifier",
  system: `${SHARED_RULES} Your role: Requirement Classifier. For each extracted item decide how well the client's own words support it:
- confirmed: explicitly stated in the client input.
- unclear: mentioned, but the detail needed to build it is not decided.
- assumption: not stated; added as a suggestion that needs client agreement.
- missing: needed for a complete brief, but the client gave no information.
Return exactly one classification per tempId with confidence 0-1 and a short rationale. Approval is a separate human decision; never mark anything approved.`,
  async run(
    client: StructuredAiClient,
    input: { projectContext: string; analysis: AnalyzerOutput },
  ): Promise<ClassifierOutput> {
    const items = input.analysis.requirements.map((item) => ({
      tempId: item.tempId,
      title: item.title,
      description: item.description,
      category: item.category,
      evidence: item.evidence,
      sourceType: item.sourceType,
    }));
    const prompt = [
      promptData("client_input_excerpt", input.projectContext, 6000),
      promptData("extracted_items_json", JSON.stringify(items), 8000),
      promptData("explicit_unknowns", JSON.stringify(input.analysis.unknowns), 2000),
      'Return JSON: { "classifications": [{ "tempId", "classification": "confirmed|unclear|assumption|missing", "confidence": 0-1, "rationale" }] }.',
    ].join("\n\n");
    const result = await client.generateJson(
      { stage: this.stage, system: this.system, prompt },
      classifierOutputSchema,
    );
    return result.data;
  },
};
