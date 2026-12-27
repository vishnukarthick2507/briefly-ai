import { describe, expect, it } from "vitest";
import { AiError } from "@/lib/ai/ai-client";
import {
  normalizeQuestionText,
  runAnalysisPipeline,
  type AnalysisPipelineInput,
} from "@/lib/workflow/orchestrator";
import {
  analyzerFixture,
  classifierFixture,
  createMockAiClient,
  gapFixture,
  pipelineHandlers,
} from "./fixtures";

const input: AnalysisPipelineInput = {
  title: "QuickBite",
  description: "An online food delivery application for local restaurants.",
  industry: "Food delivery",
  initialIdea: "I want to build an online food delivery application.",
  targetAudience: "Customers in one city",
  expectedOutcome: "Customers order food from local restaurants.",
  constraints: "Launch in one city",
};

describe("runAnalysisPipeline", () => {
  it("runs the four analysis agents in the required order", async () => {
    const client = createMockAiClient(pipelineHandlers());
    const result = await runAnalysisPipeline(client, input);
    expect(client.calls.map((call) => call.stage)).toEqual([
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
    ]);
    expect(result.stages).toEqual([
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
    ]);
  });

  it("never presents an AI inference as confirmed", async () => {
    const client = createMockAiClient(pipelineHandlers());
    const result = await runAnalysisPipeline(client, input);
    const inferred = result.requirements.find((item) => item.tempId === "R2");
    expect(inferred?.sourceType).toBe("ai_inference");
    expect(inferred?.status).toBe("assumption");
    expect(inferred?.confidence).toBeLessThanOrEqual(0.5);
  });

  it("assigns unique requirement codes in order", async () => {
    const client = createMockAiClient(pipelineHandlers());
    const result = await runAnalysisPipeline(client, input);
    expect(result.requirements.map((item) => item.requirementCode)).toEqual([
      "REQ-001",
      "REQ-002",
      "REQ-003",
    ]);
  });

  it("keeps the classifier result for stated requirements and filters unknown gap links", async () => {
    const client = createMockAiClient(pipelineHandlers());
    const result = await runAnalysisPipeline(client, input);
    expect(result.requirements.find((item) => item.tempId === "R1")?.status).toBe("confirmed");
    expect(result.requirements.find((item) => item.tempId === "R3")?.status).toBe("unclear");
    expect(result.gaps[0]?.relatedTempIds).toEqual(["R1"]);
  });

  it("removes duplicate questions and clears options for boolean questions", async () => {
    const client = createMockAiClient(pipelineHandlers());
    const result = await runAnalysisPipeline(client, input);
    const normalized = result.questions.map((question) => normalizeQuestionText(question.question));
    expect(new Set(normalized).size).toBe(normalized.length);
    const booleanQuestion = result.questions.find((question) => question.answerType === "boolean");
    expect(booleanQuestion?.options).toEqual([]);
  });

  it("adds a fallback question for every unresolved requirement and orders by priority", async () => {
    const client = createMockAiClient(pipelineHandlers());
    const result = await runAnalysisPipeline(client, input);
    const fallback = result.questions.find((question) =>
      question.relatedTempIds.includes("R3"),
    );
    expect(fallback).toBeDefined();
    expect(fallback?.question).toContain("Restaurant dispatch console");
    expect(result.questions.map((question) => question.priority)).toEqual([
      "high",
      "high",
      "medium",
    ]);
  });

  it("defaults missing classifications to unclear with low confidence", async () => {
    const client = createMockAiClient(
      pipelineHandlers({
        requirement_classifier: () => ({
          classifications: [classifierFixture.classifications[0]],
        }),
      }),
    );
    const result = await runAnalysisPipeline(client, input);
    for (const tempId of ["R2", "R3"]) {
      const requirement = result.requirements.find((item) => item.tempId === tempId);
      expect(requirement?.status).toBe("unclear");
      expect(requirement?.confidence).toBeLessThanOrEqual(0.5);
    }
  });

  it("does not confirm a requirement that has no evidence", async () => {
    const withoutEvidence = {
      ...analyzerFixture,
      requirements: analyzerFixture.requirements.map((item) =>
        item.tempId === "R1" ? { ...item, evidence: "" } : item,
      ),
    };
    const client = createMockAiClient(
      pipelineHandlers({ requirement_analyzer: () => withoutEvidence }),
      { validate: false },
    );
    const result = await runAnalysisPipeline(client, input);
    const requirement = result.requirements.find((item) => item.tempId === "R1");
    expect(requirement?.status).toBe("unclear");
    expect(requirement?.confidence).toBeLessThanOrEqual(0.3);
  });

  it("builds analysis context from the client input when the model returns little", async () => {
    const sparse = {
      requirements: analyzerFixture.requirements,
      userRoles: [],
      integrations: [],
      constraints: [],
      dataRequirements: [],
      userWorkflows: [],
      explicitExclusions: [],
      unknowns: [],
      targetUsers: [],
      businessObjective: "",
      problemStatement: "",
    };
    const client = createMockAiClient(pipelineHandlers({ requirement_analyzer: () => sparse }));
    const result = await runAnalysisPipeline(client, input);
    expect(result.analysisContext.businessObjective).toBe(input.expectedOutcome);
    expect(result.analysisContext.targetUsers).toEqual(["Customers in one city"]);
    expect(result.analysisContext.problemStatement).toContain("online food delivery");
  });

  it("stops and reports an agent failure", async () => {
    const client = createMockAiClient(
      pipelineHandlers({
        gap_risk: () => {
          throw new AiError("provider down", "provider", true);
        },
      }),
    );
    await expect(runAnalysisPipeline(client, input)).rejects.toMatchObject({
      code: "provider",
      stage: "gap_risk",
      completedStages: ["requirement_analyzer", "requirement_classifier"],
    });
    expect(client.calls).toHaveLength(3);
    expect(gapFixture.gaps.length).toBeGreaterThan(0);
  });

  it("gives every analysis agent the full project context", async () => {
    const client = createMockAiClient(pipelineHandlers());
    await runAnalysisPipeline(client, input);
    for (const stage of [
      "requirement_classifier",
      "gap_risk",
      "question_generator",
    ]) {
      const call = client.calls.find((item) => item.stage === stage);
      expect(call?.prompt).toContain("Project title: QuickBite");
      expect(call?.prompt).toContain("Target audience: Customers in one city");
      expect(call?.prompt).toContain("Expected outcome: Customers order food from local restaurants.");
      expect(call?.prompt).toContain("Additional constraints: Launch in one city");
    }
  });
});
