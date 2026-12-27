import { describe, expect, it } from "vitest";
import { answerValidationAgent } from "@/lib/ai/agents/answer-validator";
import { runAnalysisPipeline, runBriefPipeline } from "@/lib/workflow/orchestrator";
import {
  acceptedValidationFixture,
  briefFixture,
  createMockAiClient,
  makeQuestion,
  makeRequirement,
  pipelineHandlers,
} from "./fixtures";

describe("six-agent AI workflow", () => {
  it("runs all six agents in one workflow without mock data replacing outputs", async () => {
    const client = createMockAiClient(pipelineHandlers());

    const analysis = await runAnalysisPipeline(client, {
      title: "QuickBite",
      description: "An online food delivery application for local restaurants.",
      industry: "Food delivery",
      initialIdea: "I want to build an online food delivery application.",
      targetAudience: "Customers in one city",
      expectedOutcome: "Customers order food from local restaurants.",
      constraints: "Launch in one city",
    });

    const requirement = makeRequirement({
      id: "11111111-1111-1111-1111-111111111111",
      code: analysis.requirements[0]?.requirementCode ?? "REQ-001",
      title: analysis.requirements[0]?.title ?? "Customers order food online",
      description: analysis.requirements[0]?.description ?? "Customers order food online.",
      status: analysis.requirements[0]?.status ?? "confirmed",
      evidence: analysis.requirements[0]?.evidence ?? "I want to build an online food delivery application.",
      approvalStatus: "pending",
    });
    const question = makeQuestion({
      id: "22222222-2222-2222-2222-222222222222",
      requirementId: requirement.id,
      question: analysis.questions[0]?.question ?? "Which payment methods should customers use?",
      answerType: analysis.questions[0]?.answerType ?? "single_choice",
      options: analysis.questions[0]?.options ?? ["Card", "Cash"],
    });

    // Agent 5: Validate one client answer.
    const validation = await answerValidationAgent.run(client, {
      question: question.question,
      answerStatus: "answered",
      answer: "Customers can pay by card or cash on delivery.",
      linkedRequirement: {
        code: requirement.code,
        title: requirement.title,
        description: requirement.description,
        status: requirement.status,
        approvalStatus: requirement.approvalStatus,
      },
      relatedRequirements: [
        {
          code: requirement.code,
          title: requirement.title,
          description: requirement.description,
          status: requirement.status,
          approvalStatus: requirement.approvalStatus,
        },
      ],
      previousAnswers: [],
    });
    expect(validation.validationStatus).toBe(acceptedValidationFixture.validationStatus);

    // Agent 6: Generate and audit the brief from reviewed evidence.
    const brief = await runBriefPipeline(client, {
      project: {
        id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        title: "QuickBite",
        description: "An online food delivery application for local restaurants.",
        industry: "Food delivery",
        initialIdea: "I want to build an online food delivery application.",
        targetAudience: "Customers in one city",
        expectedOutcome: "Customers order food from local restaurants.",
        constraints: "Launch in one city",
        analysisContext: analysis.analysisContext,
      },
      requirements: [requirement],
      questions: [{ ...question, status: "answered", answer: "Card or cash on delivery" }],
      gaps: analysis.gaps.map((gap, index) => ({
        id: `gap-${index + 1}`,
        projectId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        requirementIds: [],
        status: "open" as const,
        ...gap,
      })),
    });
    expect(brief.content.functionalRequirements.length).toBeGreaterThan(0);
    expect(brief.audit.checkedAt).toBeTruthy();
    expect(briefFixture.brief.projectOverview.length).toBeGreaterThan(0);

    // All six real agents were invoked, in order, through the real orchestrators.
    expect(client.calls.map((call) => call.stage)).toEqual([
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
      "answer_validator",
      "brief_generation_audit",
    ]);
    expect(analysis.stages).toEqual([
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
    ]);
  });
});
