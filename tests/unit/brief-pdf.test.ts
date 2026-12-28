import { describe, expect, it } from "vitest";
import { auditFindings, pdfText, renderBriefPdf } from "@/lib/pdf/brief-pdf";
import type { Brief, BriefAudit } from "@/types";

const cleanAudit: BriefAudit = {
  missingSections: [],
  unsupportedClaims: [],
  unapprovedAssumptions: 0,
  pendingApprovals: 0,
  unresolvedHighPriorityQuestions: 0,
  unresolvedQuestions: 0,
  recommendations: [],
  checkedAt: "2026-12-28T00:00:00.000Z",
};

function brief(requirements: number): Brief {
  return {
    id: "b1",
    projectId: "p1",
    version: 2,
    auditStatus: "needs_review",
    audit: { ...cleanAudit, unresolvedQuestions: 1 },
    createdAt: "2026-12-28T00:00:00.000Z",
    content: {
      executiveSummary: "Online ordering for a bakery.",
      businessObjective: "",
      problemStatement: "",
      targetUsers: [],
      scope: [],
      outOfScope: [],
      functionalRequirements: [],
      nonFunctionalRequirements: [],
      technicalConstraints: [],
      dependencies: [],
      acceptanceCriteria: [],
      risks: [],
      assumptions: [],
      unresolvedQuestions: [],
      traceability: Array.from({ length: requirements }, (_, i) => ({
        code: `REQ-${i}`,
        title: "Online cake ordering",
        category: "functional" as const,
        classification: "confirmed" as const,
        approval: "approved" as const,
        sourceType: "client_statement" as never,
        evidence: "Customers should be able to order cakes online.",
      })),
    },
  };
}

const pageCount = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type \/Page\b(?!s)/g) ?? []).length;

describe("brief PDF", () => {
  it("states every audit finding and stays quiet when there are none", () => {
    expect(auditFindings(cleanAudit)).toEqual([]);
    expect(
      auditFindings({ ...cleanAudit, unresolvedHighPriorityQuestions: 1, pendingApprovals: 2, missingSections: ["Budget", "budget"] }),
    ).toEqual([
      "1 high-priority question is open",
      "2 requirements are waiting for approval",
      "Missing information: budget",
    ]);
  });

  it("writes out symbols the PDF fonts cannot draw", () => {
    expect(pdfText("Budget ₹ 90,000")).toBe("Budget INR 90,000");
  });

  it("renders a valid PDF, and footers do not add blank pages", async () => {
    const short = await renderBriefPdf("Bakery", brief(1));
    expect(short.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pageCount(short)).toBeLessThanOrEqual(2);
    const long = await renderBriefPdf("Bakery", brief(90));
    expect(pageCount(long)).toBeGreaterThan(2);
    expect(pageCount(long)).toBeLessThan(8);
  });
});
