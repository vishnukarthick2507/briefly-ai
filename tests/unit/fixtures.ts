import { AiError, type AiJsonRequest, type StructuredAiClient } from "@/lib/ai/ai-client";
import type { Brief, BriefContent, Question, Requirement } from "@/types";
import type { ZodType } from "zod";

export const analyzerFixture = {
  requirements: [
    {
      tempId: "R1",
      title: "Customers order food online",
      description: "Customers browse restaurant menus and place delivery orders online.",
      category: "functional",
      priority: "high",
      evidence: "I want to build an online food delivery application.",
      sourceType: "initial_input",
      confidence: 0.92,
    },
    {
      tempId: "R2",
      title: "Live courier tracking",
      description: "Customers can track the courier live on a map.",
      category: "functional",
      priority: "medium",
      evidence: "Customers can track the courier live.",
      sourceType: "ai_inference",
      confidence: 0.8,
    },
    {
      tempId: "R3",
      title: "Restaurant dispatch console",
      description: "Restaurants need a console to accept orders and manage dispatch.",
      category: "functional",
      priority: "high",
      evidence: "Restaurants need a dispatch console.",
      sourceType: "initial_input",
      confidence: 0.7,
    },
  ],
  userRoles: ["Customer", "Restaurant owner", "Courier"],
  integrations: ["Payment gateway"],
  constraints: ["Launch in one city first"],
  dataRequirements: ["Menus, orders, customers and couriers"],
  userWorkflows: ["Customer places an order and tracks delivery"],
  explicitExclusions: ["Loyalty programme at launch"],
  unknowns: ["Accepted payment methods"],
  targetUsers: ["Customers in the launch city"],
  businessObjective: "Let local restaurants accept and deliver online orders.",
  problemStatement: "Local restaurants need a simple way to sell food online.",
};

export const classifierFixture = {
  classifications: [
    {
      tempId: "R1",
      classification: "confirmed",
      confidence: 0.95,
      rationale: "The client explicitly asked for an online food delivery application.",
    },
    {
      tempId: "R2",
      classification: "confirmed",
      confidence: 0.9,
      rationale: "The classifier wrongly treats an inferred item as confirmed.",
    },
    {
      tempId: "R3",
      classification: "unclear",
      confidence: 0.55,
      rationale: "The detail needed for a dispatch console is not decided.",
    },
  ],
};

export const gapFixture = {
  gaps: [
    {
      kind: "missing_information",
      title: "Payment method",
      description: "The idea does not state how customers pay.",
      severity: "high",
      impact: "Checkout cannot be built without a payment decision.",
      resolution: "Ask the client which payment methods to support.",
      relatedTempIds: ["R1", "R_UNKNOWN"],
    },
  ],
};

export const questionFixture = {
  questions: [
    {
      question: "Which payment methods should customers use?",
      reason: "Payment method is not specified.",
      priority: "high",
      answerType: "single_choice",
      options: ["Card", "Cash", "Wallet"],
      relatedTempIds: ["R1"],
    },
    {
      question: "Which payment methods should customers use?",
      reason: "Duplicate question that must be removed.",
      priority: "low",
      answerType: "text",
      options: [],
      relatedTempIds: ["R1"],
    },
    {
      question: "Should customers be able to track their order live?",
      reason: "Delivery tracking is unclear.",
      priority: "medium",
      answerType: "boolean",
      options: ["Yes", "No"],
      relatedTempIds: ["R2"],
    },
  ],
};

export const acceptedValidationFixture = {
  interpretation: "Customers can pay by card or cash on delivery.",
  validationStatus: "accepted",
  validationNotes: "The answer is clear and consistent.",
  contradictions: [],
  requirementUpdates: [
    {
      requirementCode: "REQ-001",
      proposedStatus: "confirmed",
      proposedDescription: "Customers can pay by card or cash on delivery.",
      evidence: "Customers can pay by card or cash on delivery.",
      rationale: "The client directly described the payment options.",
    },
  ],
  newRequirements: [
    {
      title: "Refund workflow",
      description: "Admins can refund card payments from the order console.",
      category: "functional",
      priority: "medium",
      evidence: "Admins should be able to refund card payments.",
    },
  ],
  followUpQuestion: {
    question: "Who handles refunds for cash orders?",
    reason: "The cash refund process is not clear.",
    priority: "medium",
    answerType: "text",
    options: [],
  },
};

export const needsClarificationValidationFixture = {
  interpretation: "The answer is vague.",
  validationStatus: "needs_clarification",
  validationNotes: "The answer does not settle the payment method.",
  contradictions: [],
  requirementUpdates: [
    {
      requirementCode: "REQ-001",
      proposedStatus: "confirmed",
      proposedDescription: "Customers can pay online.",
      evidence: "Maybe online payment.",
      rationale: "Weak support only.",
    },
  ],
  newRequirements: [
    {
      title: "Wallet payments",
      description: "Customers can pay with a digital wallet.",
      category: "functional",
      priority: "low",
      evidence: "Wallet maybe.",
    },
  ],
  followUpQuestion: null,
};

export const conflictValidationFixture = {
  interpretation: "The answer contradicts the approved payment decision.",
  validationStatus: "conflict",
  validationNotes: "The answer conflicts with an approved requirement.",
  contradictions: [
    {
      description: "The answer removes cash on delivery, which the client already approved.",
      requirementCode: "REQ-001",
    },
  ],
  requirementUpdates: [],
  newRequirements: [],
  followUpQuestion: null,
};

export const briefFixture = {
  brief: {
    projectOverview:
      "A food delivery platform that lets local restaurants accept online orders and deliver them with couriers.",
    businessProblem: "Local restaurants need a simple way to sell food online.",
    objectives: ["Let customers place food orders online."],
    targetUsers: ["Customers in the launch city."],
    userRoles: ["Customer", "Restaurant owner", "Courier"],
    userWorkflows: ["Customer chooses dishes, pays, and tracks delivery."],
    technicalRequirements: ["Responsive web application."],
    integrationRequirements: ["Payment gateway integration."],
    dataRequirements: ["Menus, orders, customers and couriers."],
    constraints: ["Launch in one city first."],
    dependencies: ["Payment provider approval."],
    scope: ["Online ordering and delivery management."],
    outOfScope: ["Loyalty programme at launch."],
    risks: [
      {
        title: "Delivery delays",
        description: "Couriers may be unavailable at peak times.",
        severity: "medium",
      },
    ],
    acceptanceCriteria: ["A customer can place an order and receive confirmation."],
    openQuestions: ["Which payment methods are accepted?"],
  },
  audit: {
    missingSections: [],
    unsupportedClaims: [],
    recommendations: ["Resolve the open payment question before sign-off."],
    summary: "Brief is mostly complete with one open question.",
  },
};

export const completeBriefFixture = {
  brief: {
    ...briefFixture.brief,
    openQuestions: [],
  },
  audit: {
    missingSections: [],
    unsupportedClaims: [],
    recommendations: [],
    summary: "Every section is present and supported.",
  },
};

export function makeRequirement(overrides: Partial<Requirement> = {}): Requirement {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    projectId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    code: "REQ-001",
    title: "Customers order food online",
    description: "Customers browse restaurant menus and place delivery orders online.",
    category: "functional",
    status: "unclear",
    evidence: "I want to build an online food delivery application.",
    sourceType: "initial_input",
    approvalStatus: "pending",
    priority: "high",
    confidence: 0.7,
    createdAt: "2026-12-21T00:00:00.000Z",
    updatedAt: "2026-12-21T00:00:00.000Z",
    ...overrides,
  };
}

export function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: "22222222-2222-2222-2222-222222222222",
    projectId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    requirementId: "11111111-1111-1111-1111-111111111111",
    question: "Which payment methods should customers use?",
    reason: "Payment method is not specified.",
    priority: "high",
    answerType: "single_choice",
    options: ["Card", "Cash"],
    status: "open",
    answer: null,
    answerStatus: null,
    validationStatus: null,
    validationNotes: null,
    answeredAt: null,
    createdAt: "2026-12-21T00:00:00.000Z",
    updatedAt: "2026-12-21T00:00:00.000Z",
    ...overrides,
  };
}

export function makeBrief(content: BriefContent, overrides: Partial<Brief> = {}): Brief {
  return {
    id: "33333333-3333-3333-3333-333333333333",
    projectId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    version: 1,
    content,
    auditStatus: "needs_review",
    audit: {
      missingSections: [],
      unsupportedClaims: [],
      unapprovedAssumptions: 0,
      pendingApprovals: 0,
      unresolvedHighPriorityQuestions: 0,
      unresolvedQuestions: 0,
      recommendations: ["Resolve open items."],
      checkedAt: "2026-12-21T00:00:00.000Z",
    },
    createdAt: "2026-12-21T00:00:00.000Z",
    createdBy: "44444444-4444-4444-4444-444444444444",
    ...overrides,
  };
}

export type StageHandler = (request: AiJsonRequest) => unknown | Promise<unknown>;

export interface MockAiClient extends StructuredAiClient {
  calls: AiJsonRequest[];
}

/**
 * Fake structured AI client. It routes by stage and simulates the real client's
 * Zod validation, unless { validate: false } is passed for defensive tests.
 */
export function createMockAiClient(
  handlers: Record<string, StageHandler>,
  options: { validate?: boolean } = {},
): MockAiClient {
  const calls: AiJsonRequest[] = [];
  return {
    provider: "mock",
    model: "mock-gemini",
    calls,
    async generateJson<T>(request: AiJsonRequest, schema: ZodType<T>) {
      calls.push(request);
      const handler = handlers[request.stage];
      if (!handler) {
        throw new AiError(`No mock handler for stage ${request.stage}`, "provider", false);
      }
      const raw = await handler(request);
      if (options.validate === false) {
        return { data: raw as T, model: "mock-gemini", usage: {} };
      }
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        throw new AiError(
          `Mock output failed schema: ${parsed.error.issues[0]?.message ?? "invalid"}`,
          "invalid_output",
          true,
        );
      }
      return {
        data: parsed.data,
        model: "mock-gemini",
        usage: { promptTokens: 5, outputTokens: 7 },
      };
    },
  };
}

export function pipelineHandlers(overrides: Record<string, StageHandler> = {}) {
  return {
    requirement_analyzer: () => analyzerFixture,
    requirement_classifier: () => classifierFixture,
    gap_risk: () => gapFixture,
    question_generator: () => questionFixture,
    answer_validator: () => acceptedValidationFixture,
    brief_generation_audit: () => briefFixture,
    ...overrides,
  };
}
