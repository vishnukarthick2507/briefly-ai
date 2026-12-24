import { describe, expect, it } from "vitest";
import { requirementAnalyzerAgent } from "@/lib/ai/agents/requirement-analyzer";
import { requirementClassifierAgent } from "@/lib/ai/agents/requirement-classifier";
import { gapRiskAgent } from "@/lib/ai/agents/gap-risk";
import { questionGeneratorAgent } from "@/lib/ai/agents/question-generator";
import { answerValidationAgent } from "@/lib/ai/agents/answer-validator";
import { briefAuditAgent } from "@/lib/ai/agents/brief-agent";
import {
  analyzerOutputSchema,
  classifierOutputSchema,
  gapRiskOutputSchema,
  questionOutputSchema,
  answerValidationOutputSchema,
  briefGenerationOutputSchema,
} from "@/lib/ai/schemas";
import {
  acceptedValidationFixture,
  analyzerFixture,
  briefFixture,
  classifierFixture,
  createMockAiClient,
  gapFixture,
  questionFixture,
} from "./fixtures";

const projectInput = {
  title: "QuickBite",
  description: "An online food delivery application for local restaurants.",
  industry: "Food delivery",
  initialIdea: "I want to build an online food delivery application.",
  businessDomain: "Marketplace",
  targetAudience: "Customers in one city",
  expectedOutcome: "Customers order food from local restaurants.",
  budget: "Not set",
  timeline: "Three months",
  constraints: "Launch in one city",
};

const analysis = analyzerOutputSchema.parse(analyzerFixture);
const classifications = classifierOutputSchema.parse(classifierFixture);
const gaps = gapRiskOutputSchema.parse(gapFixture);
const requirementSummaries = analysis.requirements.map((item, index) => ({
  tempId: item.tempId,
  code: `REQ-${String(index + 1).padStart(3, "0")}`,
  title: item.title,
  description: item.description,
  category: item.category,
  classification: "unclear",
  evidence: item.evidence,
  priority: item.priority,
}));

const agents = [
  {
    name: "Requirement Analyzer",
    stage: "requirement_analyzer",
    schema: analyzerOutputSchema,
    fixture: analyzerFixture,
    invalidFixture: { requirements: [] },
    run: (client: ReturnType<typeof createMockAiClient>) =>
      requirementAnalyzerAgent.run(client, projectInput),
  },
  {
    name: "Requirement Classifier",
    stage: "requirement_classifier",
    schema: classifierOutputSchema,
    fixture: classifierFixture,
    invalidFixture: { classifications: [] },
    run: (client: ReturnType<typeof createMockAiClient>) =>
      requirementClassifierAgent.run(client, {
        projectContext: "I want to build an online food delivery application.",
        analysis,
      }),
  },
  {
    name: "Gap and Risk Analyzer",
    stage: "gap_risk",
    schema: gapRiskOutputSchema,
    fixture: gapFixture,
    invalidFixture: { gaps: [{ kind: "risk" }] },
    run: (client: ReturnType<typeof createMockAiClient>) =>
      gapRiskAgent.run(client, {
        clientInput: "I want to build an online food delivery application.",
        requirements: requirementSummaries,
      }),
  },
  {
    name: "Question Generator",
    stage: "question_generator",
    schema: questionOutputSchema,
    fixture: questionFixture,
    invalidFixture: { questions: [{ question: "short" }] },
    run: (client: ReturnType<typeof createMockAiClient>) =>
      questionGeneratorAgent.run(client, {
        clientInput: "I want to build an online food delivery application.",
        requirements: requirementSummaries,
        classifications,
        gaps,
      }),
  },
  {
    name: "Answer Validator",
    stage: "answer_validator",
    schema: answerValidationOutputSchema,
    fixture: acceptedValidationFixture,
    invalidFixture: { interpretation: "" },
    run: (client: ReturnType<typeof createMockAiClient>) =>
      answerValidationAgent.run(client, {
        question: "Which payment methods should customers use?",
        answerStatus: "answered",
        answer: "Customers can pay by card or cash on delivery.",
        linkedRequirement: {
          code: "REQ-001",
          title: "Customers order food online",
          description: "Customers place orders online.",
          status: "unclear",
          approvalStatus: "pending",
        },
        relatedRequirements: [],
        previousAnswers: [],
      }),
  },
  {
    name: "Brief and Audit Agent",
    stage: "brief_generation_audit",
    schema: briefGenerationOutputSchema,
    fixture: briefFixture,
    invalidFixture: { brief: { projectOverview: "too short" }, audit: {} },
    run: (client: ReturnType<typeof createMockAiClient>) =>
      briefAuditAgent.run(client, {
        project: { title: projectInput.title, description: projectInput.description },
        requirements: [],
        questions: [],
        gaps: [],
      }),
  },
];

describe("six AI agents use the shared structured client", () => {
  for (const agent of agents) {
    it(`${agent.name} sends one call on its own stage and returns validated data`, async () => {
      const client = createMockAiClient({ [agent.stage]: () => agent.fixture });
      const result = await agent.run(client);
      expect(client.calls).toHaveLength(1);
      expect(client.calls[0]?.stage).toBe(agent.stage);
      expect(client.calls[0]?.system.length).toBeGreaterThan(20);
      expect(client.calls[0]?.prompt.length).toBeGreaterThan(20);
      expect(agent.schema.safeParse(result).success).toBe(true);
    });

    it(`${agent.name} rejects an output that fails its Zod schema`, async () => {
      const client = createMockAiClient({ [agent.stage]: () => agent.invalidFixture });
      await expect(agent.run(client)).rejects.toMatchObject({ code: "invalid_output" });
    });
  }
});
