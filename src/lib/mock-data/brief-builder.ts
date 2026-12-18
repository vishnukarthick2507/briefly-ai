import type {
  AuditStatus,
  Brief,
  BriefAssumption,
  BriefAudit,
  BriefContent,
  BriefOpenQuestion,
  BriefRequirement,
  BriefRisk,
  Project,
  Requirement,
} from "@/types";

function toBriefRequirement(requirement: Requirement): BriefRequirement {
  return {
    id: requirement.id,
    code: requirement.code,
    title: requirement.title,
    description: requirement.description,
    status: requirement.status,
    approvalStatus: requirement.approvalStatus,
    priority: requirement.priority,
    evidence: requirement.evidence,
  };
}

/**
 * Builds the brief strictly from the current project state. Rejected items are
 * left out, assumptions stay labelled, and unapproved items are never shown as
 * confirmed.
 */
export function createBriefDraft(project: Project): {
  content: BriefContent;
  auditStatus: AuditStatus;
  audit: BriefAudit;
} {
  const context = project.analysisContext;
  const active = project.requirements.filter(
    (requirement) => requirement.approvalStatus !== "rejected",
  );
  const rejected = project.requirements.filter(
    (requirement) => requirement.approvalStatus === "rejected",
  );
  const questionsById = new Map(project.questions.map((question) => [question.id, question]));

  const functionalRequirements = active
    .filter(
      (requirement) =>
        requirement.category === "functional" || requirement.category === "integration",
    )
    .map(toBriefRequirement);

  const nonFunctionalRequirements = active
    .filter((requirement) =>
      ["non_functional", "performance", "usability", "security", "business"].includes(
        requirement.category,
      ),
    )
    .map(toBriefRequirement);

  const technicalConstraints = [
    ...active
      .filter((requirement) => requirement.category === "constraint")
      .map(
        (requirement) =>
          `${requirement.code} — ${requirement.title}: ${requirement.description}${requirement.status !== "confirmed" ? ` (${requirement.status}, not confirmed)` : ""}`,
      ),
    ...(context?.technicalConstraints ?? []),
  ];

  // Ensure every active requirement appears in at least one section.
  const placedIds = new Set(
    [...functionalRequirements, ...nonFunctionalRequirements].map((item) => item.id),
  );
  const otherRequirements = active.filter((requirement) => !placedIds.has(requirement.id));
  for (const requirement of otherRequirements) {
    if (requirement.category === "constraint") continue;
    functionalRequirements.push(toBriefRequirement(requirement));
  }

  const dependencies = [...(context?.dependencies ?? [])];
  for (const gap of project.gaps) {
    if (gap.kind === "dependency" && gap.status === "open") {
      const entry = `${gap.title} (to confirm)`;
      if (!dependencies.includes(entry)) dependencies.push(entry);
    }
  }

  const assumptions: BriefAssumption[] = active
    .filter((requirement) => requirement.status === "assumption")
    .map((requirement) => ({
      code: requirement.code,
      text: `${requirement.title} — ${requirement.description}`,
      approved: requirement.approvalStatus === "approved",
      evidence: requirement.evidence,
    }));

  const unresolvedQuestions: BriefOpenQuestion[] = project.questions
    .filter((question) => question.status !== "answered" && question.status !== "resolved")
    .map((question) => ({
      id: question.id,
      question: question.question,
      priority: question.priority,
      status: question.status,
      reason: question.reason,
    }));

  const risks: BriefRisk[] = project.gaps.map((gap) => ({
    id: gap.id,
    kind: gap.kind,
    title: gap.title,
    description: gap.description,
    severity: gap.severity,
    mitigation: gap.resolution,
    status: gap.status,
  }));

  const scope = active.map(
    (requirement) => `${requirement.code} · ${requirement.title}`,
  );
  const outOfScope = [
    ...(context?.outOfScope ?? [
      "Features that are not listed in approved requirements",
      "Unvalidated suggestions and later-phase ideas",
    ]),
    ...rejected.map(
      (requirement) => `${requirement.title} (${requirement.code} rejected in review)`,
    ),
  ];

  const approvedCount = active.filter(
    (requirement) => requirement.approvalStatus === "approved",
  ).length;
  const pendingApprovals = active.filter(
    (requirement) => requirement.approvalStatus === "pending",
  ).length;
  const unresolvedCount = unresolvedQuestions.length;

  const executiveSummary =
    `This brief defines the current agreed scope for ${project.title}. ` +
    `It brings together ${active.length} requirement${active.length === 1 ? "" : "s"} drawn from the initial idea and client clarifications. ` +
    `${approvedCount} ${approvedCount === 1 ? "is" : "are"} approved for delivery. ` +
    (unresolvedCount > 0 || pendingApprovals > 0
      ? "Some decisions still need review; those items are marked clearly and must not be treated as settled."
      : "Every active requirement is approved and no clarifying question is left open.");

  const nonEmptySections: Array<[string, boolean]> = [
    ["Project overview", executiveSummary.trim().length > 0],
    ["Business objective", Boolean(context?.businessObjective?.trim())],
    ["Problem statement", Boolean(context?.problemStatement?.trim())],
    ["Target users", (context?.targetUsers.length ?? 0) > 0],
    ["Project scope", scope.length > 0],
    ["Out-of-scope items", outOfScope.length > 0],
    ["Functional requirements", functionalRequirements.length > 0],
    ["Non-functional requirements", nonFunctionalRequirements.length > 0],
    ["Technical constraints", technicalConstraints.length > 0],
    ["Dependencies", dependencies.length > 0],
    ["Acceptance criteria", (context?.acceptanceCriteria.length ?? 0) > 0],
    ["Risks", risks.length > 0],
  ];

  const missingSections = nonEmptySections
    .filter(([, present]) => !present)
    .map(([name]) => name);

  const unsupportedClaims = active
    .filter((requirement) => requirement.evidence.trim().length === 0)
    .map((requirement) => `${requirement.code} has no source evidence`);

  const unapprovedAssumptions = assumptions.filter(
    (assumption) => !assumption.approved,
  ).length;
  const unresolvedHighPriorityQuestions = unresolvedQuestions.filter(
    (question) => question.priority === "high",
  ).length;

  const recommendations: string[] = [];
  if (missingSections.length > 0) {
    recommendations.push(`Complete the missing sections: ${missingSections.join(", ")}.`);
  }
  if (unsupportedClaims.length > 0) {
    recommendations.push("Add evidence for requirements that have no source.");
  }
  if (unresolvedHighPriorityQuestions > 0) {
    recommendations.push(
      `Resolve ${unresolvedHighPriorityQuestions} high-priority question${unresolvedHighPriorityQuestions === 1 ? "" : "s"} before sharing this brief.`,
    );
  }
  if (unapprovedAssumptions > 0) {
    recommendations.push(
      `Get explicit client agreement for ${unapprovedAssumptions} unapproved assumption${unapprovedAssumptions === 1 ? "" : "s"}, or remove ${unapprovedAssumptions === 1 ? "it" : "them"} from scope.`,
    );
  }
  if (pendingApprovals > 0) {
    recommendations.push(
      `Record a review decision for ${pendingApprovals} pending requirement${pendingApprovals === 1 ? "" : "s"}.`,
    );
  }
  if (unresolvedCount - unresolvedHighPriorityQuestions > 0) {
    recommendations.push(
      `Confirm the remaining ${unresolvedCount - unresolvedHighPriorityQuestions} lower-priority unresolved question${unresolvedCount - unresolvedHighPriorityQuestions === 1 ? "" : "s"}.`,
    );
  }

  const blocked = active.length === 0 || functionalRequirements.length === 0;
  const auditStatus: AuditStatus = blocked
    ? "blocked"
    : missingSections.length > 0 ||
        unsupportedClaims.length > 0 ||
        pendingApprovals > 0 ||
        unapprovedAssumptions > 0 ||
        unresolvedCount > 0
      ? "needs_review"
      : "pass";

  if (recommendations.length === 0) {
    recommendations.push(
      "All active requirements are approved and no clarifying question is open. The brief is ready for client sign-off.",
    );
  }
  if (auditStatus !== "pass") {
    recommendations.push(
      "Do not present open items as agreed scope. This is a draft until the client signs off.",
    );
  }

  const audit: BriefAudit = {
    missingSections,
    unsupportedClaims,
    unapprovedAssumptions,
    pendingApprovals,
    unresolvedHighPriorityQuestions,
    unresolvedQuestions: unresolvedCount,
    recommendations,
    checkedAt: new Date().toISOString(),
  };

  // Referenced to keep the map useful for future traceability annotations.
  void questionsById;

  const content: BriefContent = {
    executiveSummary,
    businessObjective:
      context?.businessObjective ??
      `Deliver a focused first release that solves the stated need for ${project.industry.toLowerCase()} users, with every requirement validated against client evidence.`,
    problemStatement:
      context?.problemStatement ??
      `The client described the need as: “${project.initialIdea}” The operating details around this need must be confirmed before delivery.`,
    targetUsers: context?.targetUsers ?? [
      "End users described in the initial project idea",
      "The client team responsible for reviewing and accepting the delivery",
    ],
    scope,
    outOfScope,
    functionalRequirements,
    nonFunctionalRequirements,
    technicalConstraints,
    dependencies,
    acceptanceCriteria: [
      ...(context?.acceptanceCriteria ?? [
        "Every requirement listed in scope works as described and is accepted by the client.",
      ]),
      "Every included requirement can be traced to its source evidence and approval state.",
    ],
    risks,
    assumptions,
    unresolvedQuestions,
  };

  return { content, auditStatus, audit };
}

export function createNextBrief(project: Project, id: string, now: string): Brief {
  const draft = createBriefDraft(project);
  const version =
    project.briefs.reduce((max, brief) => Math.max(max, brief.version), 0) + 1;
  return {
    id,
    projectId: project.id,
    version,
    content: draft.content,
    auditStatus: draft.auditStatus,
    audit: { ...draft.audit, checkedAt: now },
    createdAt: now,
  };
}

export function createSeedBrief(
  project: Project,
  options: { id: string; version: number; createdAt: string },
): Brief {
  const draft = createBriefDraft(project);
  return {
    id: options.id,
    projectId: project.id,
    version: options.version,
    content: draft.content,
    auditStatus: draft.auditStatus,
    audit: { ...draft.audit, checkedAt: options.createdAt },
    createdAt: options.createdAt,
  };
}
