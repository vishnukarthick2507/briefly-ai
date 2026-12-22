import { describe, expect, it } from "vitest";
import { createGeminiClient, isAiConfigured } from "@/lib/ai/ai-client";
import { runAnalysisPipeline } from "@/lib/workflow/orchestrator";
import { loadLocalEnv } from "../helpers/local";

loadLocalEnv();
const runRealGemini = process.env.RUN_REAL_GEMINI === "1";

const describeReal = runRealGemini ? describe : describe.skip;

describeReal("real Gemini integration (local environment)", () => {
  it("runs the four analysis agents against the real Gemini API", async () => {
    expect(isAiConfigured()).toBe(true);
    const client = createGeminiClient({ maxAttempts: 2 });
    const result = await runAnalysisPipeline(client, {
      title: "QuickBite Food Delivery",
      description: "An online food delivery application for local restaurants.",
      industry: "Food delivery",
      initialIdea: "I want to build an online food delivery application.",
      targetAudience: "Customers in one city",
      expectedOutcome: "Customers can order food from local restaurants and get it delivered.",
    });

    expect(result.stages).toEqual([
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
    ]);
    expect(result.requirements.length).toBeGreaterThanOrEqual(2);
    expect(result.requirements.every((item) => /^REQ-\d{3}$/.test(item.requirementCode ?? ""))).toBe(
      true,
    );
    expect(result.questions.length).toBeGreaterThanOrEqual(1);
    expect(result.analysisContext.businessObjective.length).toBeGreaterThan(10);
    // Every unresolved requirement must have at least one question.
    const covered = new Set(result.questions.flatMap((question) => question.relatedTempIds));
    for (const requirement of result.requirements) {
      if (requirement.status !== "confirmed") {
        expect(covered.has(requirement.tempId)).toBe(true);
      }
    }
  }, 240_000);
});
