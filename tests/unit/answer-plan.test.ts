import { describe, expect, it } from "vitest";
import { answerValidationOutputSchema } from "@/lib/ai/schemas";
import { planAnswerEffects } from "@/lib/workflow/orchestrator";
import {
  acceptedValidationFixture,
  conflictValidationFixture,
  makeQuestion,
  makeRequirement,
  needsClarificationValidationFixture,
} from "./fixtures";

const linked = makeRequirement({ id: "req-linked", code: "REQ-002", title: "Payment options" });
const other = makeRequirement({ id: "req-other", code: "REQ-001" });

const accepted = answerValidationOutputSchema.parse(acceptedValidationFixture);
const needsClarification = answerValidationOutputSchema.parse(
  needsClarificationValidationFixture,
);
const conflict = answerValidationOutputSchema.parse(conflictValidationFixture);

describe("planAnswerEffects", () => {
  it("applies requirement updates, new requirements and a follow-up for an accepted answer", () => {
    const plan = planAnswerEffects({
      question: makeQuestion({ requirementId: linked.id }),
      answerStatus: "answered",
      answer: "Customers can pay by card or cash on delivery.",
      linkedRequirement: linked,
      requirements: [other, linked],
      validation: accepted,
    });
    expect(plan.validationStatus).toBe("accepted");
    expect(plan.updates.map((update) => update.requirementCode).sort()).toEqual([
      "REQ-001",
      "REQ-002",
    ]);
    expect(plan.updates.every((update) => update.after.approvalStatus === "pending")).toBe(true);
    expect(plan.newRequirements).toHaveLength(1);
    expect(plan.followUpQuestion?.question).toBe("Who handles refunds for cash orders?");
  });

  it("never silently confirms scope from an uncertain answer", () => {
    const plan = planAnswerEffects({
      question: makeQuestion({ requirementId: linked.id }),
      answerStatus: "answered",
      answer: "Maybe online payment.",
      linkedRequirement: linked,
      requirements: [other, linked],
      validation: needsClarification,
    });
    expect(plan.validationStatus).toBe("needs_clarification");
    expect(plan.updates).toEqual([]);
    expect(plan.newRequirements).toEqual([]);
    expect(plan.followUpQuestion?.question).toContain("more detail");
  });

  it("blocks changes to an approved requirement and converts them to a conflict", () => {
    const approved = makeRequirement({
      id: "req-approved",
      code: "REQ-001",
      approvalStatus: "approved",
      status: "confirmed",
      description: "Customers can pay by card or cash on delivery.",
    });
    const validation = answerValidationOutputSchema.parse({
      ...accepted,
      requirementUpdates: [
        {
          requirementCode: "REQ-001",
          proposedStatus: "confirmed",
          proposedDescription: "Customers must pay by card only.",
          evidence: "Customers must pay by card only.",
          rationale: "Contradicts the approved scope.",
        },
      ],
    });
    const plan = planAnswerEffects({
      question: makeQuestion({ requirementId: approved.id }),
      answerStatus: "answered",
      answer: "Customers must pay by card only.",
      linkedRequirement: approved,
      requirements: [approved],
      validation,
    });
    expect(plan.validationStatus).toBe("conflict");
    expect(plan.blockedUpdates).toHaveLength(1);
    expect(plan.blockedUpdates[0]?.requirementCode).toBe("REQ-001");
    expect(plan.updates).toEqual([]);
    expect(plan.newRequirements).toEqual([]);
    expect(plan.followUpQuestion?.question).toContain("conflicts");
  });

  it("adds a conflict follow-up question when the model did not return one", () => {
    const plan = planAnswerEffects({
      question: makeQuestion(),
      answerStatus: "answered",
      answer: "No cash payments. Card only.",
      linkedRequirement: other,
      requirements: [other],
      validation: conflict,
    });
    expect(plan.validationStatus).toBe("conflict");
    expect(plan.contradictions).toHaveLength(1);
    expect(plan.updates).toEqual([]);
    expect(plan.newRequirements).toEqual([]);
    expect(plan.followUpQuestion).not.toBeNull();
    expect(plan.followUpQuestion?.question).toMatch(/conflicts with an earlier decision/i);
  });

  it("keeps the model follow-up question for a conflict", () => {
    const validation = answerValidationOutputSchema.parse({
      ...conflict,
      followUpQuestion: {
        question: "Should card-only payments replace the approved cash option?",
        reason: "The answer changes an approved decision.",
        priority: "high",
        answerType: "boolean",
        options: ["Yes", "No"],
      },
    });
    const plan = planAnswerEffects({
      question: makeQuestion(),
      answerStatus: "answered",
      answer: "Card only.",
      linkedRequirement: other,
      requirements: [other],
      validation,
    });
    expect(plan.followUpQuestion?.question).toBe(
      "Should card-only payments replace the approved cash option?",
    );
  });

  it("records skipped and undecided answers without changing requirements", () => {
    for (const answerStatus of ["skipped", "undecided"] as const) {
      const plan = planAnswerEffects({
        question: makeQuestion(),
        answerStatus,
        answer: null,
        linkedRequirement: other,
        requirements: [other],
        validation: accepted,
      });
      expect(plan.validationStatus).toBe("undecided");
      expect(plan.updates).toEqual([]);
      expect(plan.newRequirements).toEqual([]);
      expect(plan.followUpQuestion).toBeNull();
    }
  });
});
