import { describe, expect, it } from "vitest";
import { createGeminiClient, isAiConfigured } from "@/lib/ai/ai-client";
import { answerValidationAgent } from "@/lib/ai/agents/answer-validator";
import { runAnalysisPipeline, runBriefPipeline } from "@/lib/workflow/orchestrator";
import { loadLocalEnv } from "../helpers/local";

loadLocalEnv();
const runRealGemini = process.env.RUN_REAL_GEMINI === "1";

const describeReal = runRealGemini ? describe : describe.skip;

describeReal("real Gemini integration (local environment)", () => {
  it("runs all six agents against the real Gemini API", async () => {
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
    expect(result.requirements.length).toBeGreaterThanOrEqual(1);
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

    // Agent 5: validate a real answer against the first generated question.
    const question = result.questions[0]!;
    const linkedDraft = result.requirements.find((item) =>
      question.relatedTempIds.includes(item.tempId),
    );
    const linked = linkedDraft
      ? {
          code: linkedDraft.requirementCode ?? "REQ-001",
          title: linkedDraft.title,
          description: linkedDraft.description,
          status: linkedDraft.status,
          approvalStatus: "pending",
        }
      : null;
    const answer = question.answerType === "boolean"
      ? "Yes"
      : question.answerType === "single_choice" || question.answerType === "multi_choice"
        ? (question.options[0] ?? "Use the simplest supported option.")
        : "Use the simplest standard approach for a first release in one city.";
    const validation = await answerValidationAgent.run(client, {
      question: question.question,
      answerStatus: "answered",
      answer,
      projectContext:
        "Project title: QuickBite Food Delivery\nShort description: An online food delivery application for local restaurants.",
      linkedRequirement: linked,
      relatedRequirements: result.requirements.map((item) => ({
        code: item.requirementCode ?? "REQ-001",
        title: item.title,
        description: item.description,
        status: item.status,
        approvalStatus: "pending",
      })),
      previousAnswers: [],
    });
    expect(validation.validationStatus).toBeTruthy();
    expect(validation.interpretation.length).toBeGreaterThan(2);

    // Agent 6: generate and audit the brief from the real analysis results.
    const now = new Date().toISOString();
    const brief = await runBriefPipeline(client, {
      project: {
        id: "00000000-0000-0000-0000-000000000006",
        title: "QuickBite Food Delivery",
        description: "An online food delivery application for local restaurants.",
        industry: "Food delivery",
        initialIdea: "I want to build an online food delivery application.",
        targetAudience: "Customers in one city",
        expectedOutcome:
          "Customers can order food from local restaurants and get it delivered.",
        analysisContext: result.analysisContext,
      },
      requirements: result.requirements.map((item, index) => ({
        id: `00000000-0000-0000-0000-0000000001${String(index).padStart(2, "0")}`,
        projectId: "00000000-0000-0000-0000-000000000006",
        code: item.requirementCode ?? `REQ-${String(index + 1).padStart(3, "0")}`,
        title: item.title,
        description: item.description,
        category: item.category,
        status: item.status,
        evidence: item.evidence,
        sourceType: item.sourceType,
        approvalStatus: "pending" as const,
        priority: item.priority,
        confidence: item.confidence ?? null,
        createdAt: now,
        updatedAt: now,
      })),
      questions: result.questions.map((item, index) => ({
        id: `00000000-0000-0000-0000-0000000002${String(index).padStart(2, "0")}`,
        projectId: "00000000-0000-0000-0000-000000000006",
        requirementId: null,
        question: item.question,
        reason: item.reason,
        priority: item.priority,
        answerType: item.answerType,
        options: item.options,
        status: "open" as const,
        answer: null,
        answerStatus: null,
        validationStatus: null,
        validationNotes: null,
        answeredAt: null,
        createdAt: now,
        updatedAt: now,
      })),
      gaps: result.gaps.map((gap, index) => ({
        id: `00000000-0000-0000-0000-0000000003${String(index).padStart(2, "0")}`,
        projectId: "00000000-0000-0000-0000-000000000006",
        kind: gap.kind,
        title: gap.title,
        description: gap.description,
        severity: gap.severity,
        impact: gap.impact,
        resolution: gap.resolution,
        requirementIds: [],
        status: "open" as const,
      })),
    });
    expect(brief.content.functionalRequirements.length).toBeGreaterThan(0);
    expect(brief.audit.checkedAt).toBeTruthy();
    expect(brief.aiSummary.length).toBeGreaterThan(0);
  }, 360_000);
});
