import { describe, expect, it } from "vitest";
import { briefGenerationOutputSchema } from "@/lib/ai/schemas";
import { runBriefPipeline, type BriefPipelineInput } from "@/lib/workflow/orchestrator";
import {
  briefFixture,
  completeBriefFixture,
  createMockAiClient,
  makeQuestion,
  makeRequirement,
} from "./fixtures";

const project: BriefPipelineInput["project"] = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  title: "QuickBite",
  description: "An online food delivery application for local restaurants.",
  industry: "Food delivery",
  initialIdea: "I want to build an online food delivery application.",
  targetAudience: "Customers in one city",
  expectedOutcome: "Customers order food from local restaurants.",
  constraints: "Launch in one city",
  analysisContext: {
    targetUsers: ["Customers in one city"],
    outOfScope: ["Loyalty programme at launch"],
    technicalConstraints: ["Launch in one city"],
    dependencies: ["Payment gateway"],
    acceptanceCriteria: [],
    businessObjective: "Let local restaurants sell food online.",
    problemStatement: "Restaurants need online ordering.",
    userRoles: ["Customer", "Restaurant owner"],
    userWorkflows: ["Order and delivery"],
    dataRequirements: ["Orders and menus"],
    integrations: ["Payment gateway"],
    exclusions: ["Loyalty programme at launch"],
    unknowns: ["Payment method"],
  },
};

describe("runBriefPipeline", () => {
  it("builds the SRS from database state and flags pending or open items", async () => {
    const client = createMockAiClient({
      brief_generation_audit: () => briefFixture,
    });
    const requirements = [
      makeRequirement({ id: "r1", code: "REQ-001", approvalStatus: "approved", status: "confirmed" }),
      makeRequirement({
        id: "r2",
        code: "REQ-002",
        category: "non_functional",
        approvalStatus: "pending",
        status: "confirmed",
      }),
      makeRequirement({
        id: "r3",
        code: "REQ-003",
        title: "Live courier tracking",
        status: "assumption",
        sourceType: "ai_inference",
        approvalStatus: "pending",
      }),
      makeRequirement({
        id: "r4",
        code: "REQ-004",
        title: "Loyalty points",
        approvalStatus: "rejected",
      }),
    ];
    const questions = [
      makeQuestion({ id: "q1", status: "open", priority: "high" }),
      makeQuestion({ id: "q2", status: "answered", answer: "Card and cash", requirementId: "r1" }),
    ];
    const gaps = [
      {
        id: "g1",
        projectId: project.id,
        kind: "risk" as const,
        title: "Delivery delays",
        description: "Couriers may be unavailable at peak times.",
        severity: "medium" as const,
        impact: "Late orders.",
        resolution: "Plan courier capacity.",
        requirementIds: ["r1"],
        status: "open" as const,
      },
    ];

    const result = await runBriefPipeline(client, {
      project,
      requirements,
      questions,
      gaps,
    });

    expect(client.calls).toHaveLength(1);
    expect(client.calls[0]?.stage).toBe("brief_generation_audit");
    expect(result.content.functionalRequirements.map((item) => item.code)).not.toContain(
      "REQ-004",
    );
    expect(result.content.functionalRequirements.map((item) => item.code)).toEqual(
      expect.arrayContaining(["REQ-001", "REQ-003"]),
    );
    expect(result.content.nonFunctionalRequirements.map((item) => item.code)).toContain("REQ-002");
    expect(result.content.assumptions).toHaveLength(1);
    expect(result.content.unresolvedQuestions.some((item) => item.id === "q1")).toBe(true);
    expect(result.content.risks[0]?.title).toBe("Delivery delays");
    expect(result.content.traceability).toHaveLength(4);
    expect(result.audit.pendingApprovals).toBe(2);
    expect(result.audit.unapprovedAssumptions).toBe(1);
    expect(result.audit.unresolvedQuestions).toBe(1);
    expect(result.auditStatus).toBe("needs_review");
  });

  it("passes the audit when scope is approved and no item is open", async () => {
    const output = briefGenerationOutputSchema.parse(completeBriefFixture);
    const client = createMockAiClient({
      brief_generation_audit: () => output,
    });
    const requirements = [
      makeRequirement({
        id: "r1",
        code: "REQ-001",
        approvalStatus: "approved",
        status: "confirmed",
      }),
      makeRequirement({
        id: "r2",
        code: "REQ-002",
        category: "non_functional",
        title: "Fast page loads",
        approvalStatus: "approved",
        status: "confirmed",
      }),
    ];
    const result = await runBriefPipeline(client, {
      project,
      requirements,
      questions: [makeQuestion({ id: "q1", status: "answered", answer: "Card and cash" })],
      gaps: [
        {
          id: "g1",
          projectId: project.id,
          kind: "risk",
          title: "Courier capacity",
          description: "Peak demand can exceed courier supply.",
          severity: "medium",
          impact: "Late orders.",
          resolution: "Plan courier shifts.",
          requirementIds: [],
          status: "open",
        },
      ],
    });
    expect(result.auditStatus).toBe("pass");
    expect(result.audit.pendingApprovals).toBe(0);
    expect(result.audit.unresolvedQuestions).toBe(0);
    expect(result.content.outOfScope.length).toBeGreaterThan(0);
    expect(result.content.acceptanceCriteria.length).toBeGreaterThan(0);
  });

  it("blocks the audit when no functional requirement exists", async () => {
    const client = createMockAiClient({
      brief_generation_audit: () => briefFixture,
    });
    const result = await runBriefPipeline(client, {
      project,
      requirements: [],
      questions: [],
      gaps: [],
    });
    expect(result.auditStatus).toBe("blocked");
  });
});
