import { AiError, type AiJsonResult, type StructuredAiClient } from "@/lib/ai/ai-client";
import { requirementAnalyzerAgent } from "@/lib/ai/agents/requirement-analyzer";
import { requirementClassifierAgent } from "@/lib/ai/agents/requirement-classifier";
import { gapRiskAgent } from "@/lib/ai/agents/gap-risk";
import { questionGeneratorAgent } from "@/lib/ai/agents/question-generator";
import { answerValidationAgent } from "@/lib/ai/agents/answer-validator";
import { briefAuditAgent } from "@/lib/ai/agents/brief-agent";
import { truncate } from "@/lib/utils";
import type {
  AnalysisContext,
  ApprovalStatus,
  AuditStatus,
  BriefAudit,
  BriefContent,
  BriefRequirement,
  BriefRisk,
  GapItem,
  GapKind,
  Priority,
  Question,
  QuestionStatus,
  Requirement,
  RequirementCategory,
  RequirementStatus,
  Severity,
  SourceType,
} from "@/types";

export interface AnalysisPipelineInput {
  title: string;
  description: string;
  industry: string;
  initialIdea: string;
  businessDomain?: string | null;
  targetAudience?: string | null;
  expectedOutcome?: string | null;
  budget?: string | null;
  timeline?: string | null;
  constraints?: string | null;
}

export type RequirementDraft = Omit<
  Requirement,
  "id" | "projectId" | "code" | "approvalStatus" | "createdAt" | "updatedAt"
> & { tempId: string; rationale?: string; requirementCode?: string };

export type GapDraft = Omit<GapItem, "id" | "projectId" | "requirementIds" | "status"> & {
  relatedTempIds: string[];
};

export type QuestionDraft = Pick<
  Question,
  "question" | "reason" | "priority" | "answerType" | "options"
> & { relatedTempIds: string[] };

export interface AnalysisPipelineResult {
  requirements: RequirementDraft[];
  gaps: GapDraft[];
  questions: QuestionDraft[];
  analysisContext: AnalysisContext;
  stages: string[];
}

const AI_META = { promptTokens: 0, outputTokens: 0 };
export const EMPTY_USAGE: AiJsonResult<unknown>["usage"] = AI_META;

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

/**
 * Runs one agent stage and attaches the failing stage plus the stages that
 * already completed. Callers can show which agent failed, not a generic error.
 */
async function runAgentStage<T>(
  stage: string,
  completed: string[],
  run: () => Promise<T>,
): Promise<T> {
  try {
    const result = await run();
    completed.push(stage);
    return result;
  } catch (error) {
    if (error instanceof AiError) {
      error.stage = error.stage ?? stage;
      error.completedStages = error.completedStages ?? [...completed];
    }
    throw error;
  }
}

/** Full project context shared with every analysis agent. */
export function buildProjectContext(input: AnalysisPipelineInput): string {
  const lines = [
    `Project title: ${input.title}`,
    `Short description: ${input.description}`,
    `Industry: ${input.industry}`,
    `Initial client idea:\n${input.initialIdea}`,
  ];
  if (input.businessDomain) lines.push(`Business domain: ${input.businessDomain}`);
  if (input.targetAudience) lines.push(`Target audience: ${input.targetAudience}`);
  if (input.expectedOutcome) lines.push(`Expected outcome: ${input.expectedOutcome}`);
  if (input.budget) lines.push(`Budget: ${input.budget}`);
  if (input.timeline) lines.push(`Timeline: ${input.timeline}`);
  if (input.constraints) lines.push(`Additional constraints: ${input.constraints}`);
  return lines.join("\n");
}

/** Normalises question text so near-duplicate questions compare equal. */
export function normalizeQuestionText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Deterministic server-side orchestrator for requirement analysis.
 * Agents: Analyzer -> Classifier -> Gap & Risk -> Question Generator.
 */
export async function runAnalysisPipeline(
  client: StructuredAiClient,
  input: AnalysisPipelineInput,
): Promise<AnalysisPipelineResult> {
  const stages: string[] = [];

  const analysis = await runAgentStage(requirementAnalyzerAgent.stage, stages, () =>
    requirementAnalyzerAgent.run(client, input),
  );

  const projectContext = buildProjectContext(input);

  const classificationResult = await runAgentStage(
    requirementClassifierAgent.stage,
    stages,
    () =>
      requirementClassifierAgent.run(client, {
        projectContext,
        analysis,
      }),
  );

  const classificationById = new Map(
    classificationResult.classifications.map((item) => [item.tempId, item]),
  );

  const requirements: RequirementDraft[] = analysis.requirements.map((item) => {
    const classified = classificationById.get(item.tempId);
    let status: RequirementStatus = classified?.classification ?? "unclear";
    let confidence = classified?.confidence ?? Math.min(item.confidence, 0.5);
    // Deterministic guard: AI inferences can never be presented as confirmed.
    if (item.sourceType === "ai_inference" && status === "confirmed") {
      status = "assumption";
      confidence = Math.min(confidence, 0.5);
    }
    if (!item.evidence || item.evidence.trim().length < 2) {
      status = status === "missing" ? "missing" : "unclear";
      confidence = Math.min(confidence, 0.3);
    }
    return {
      tempId: item.tempId,
      title: item.title,
      description: item.description,
      category: item.category,
      status,
      evidence: item.evidence,
      sourceType: item.sourceType,
      priority: item.priority,
      confidence: Math.round(Math.max(0, Math.min(1, confidence)) * 1000) / 1000,
      rationale: classified?.rationale,
    };
  });

  // Requirement codes are assigned in order after analysis.
  requirements.forEach((requirement, index) => {
    requirement.requirementCode = `REQ-${String(index + 1).padStart(3, "0")}`;
  });

  const requirementSummaries = requirements.map((requirement) => ({
    tempId: requirement.tempId,
    code: requirement.requirementCode,
    title: requirement.title,
    description: requirement.description,
    category: requirement.category,
    classification: requirement.status,
    evidence: requirement.evidence,
    priority: requirement.priority,
  }));

  const gapResult = await runAgentStage(gapRiskAgent.stage, stages, () =>
    gapRiskAgent.run(client, {
      clientInput: projectContext,
      requirements: requirementSummaries,
    }),
  );

  const validTempIds = new Set(requirements.map((requirement) => requirement.tempId));

  const gaps: GapDraft[] = gapResult.gaps.map((gap) => ({
    kind: gap.kind as GapKind,
    title: gap.title,
    description: gap.description,
    severity: gap.severity as Severity,
    impact: gap.impact,
    resolution: gap.resolution,
    relatedTempIds: gap.relatedTempIds.filter((id) => validTempIds.has(id)),
  }));

  const questionResult = await runAgentStage(questionGeneratorAgent.stage, stages, () =>
    questionGeneratorAgent.run(client, {
      clientInput: projectContext,
      requirements: requirementSummaries,
      classifications: classificationResult,
      gaps: gapResult,
    }),
  );

  const questions: QuestionDraft[] = [];
  const seenQuestions = new Set<string>();
  for (const question of questionResult.questions) {
    const key = normalizeQuestionText(question.question);
    if (!key || seenQuestions.has(key)) continue;
    seenQuestions.add(key);
    questions.push({
      question: question.question,
      reason: question.reason,
      priority: question.priority as Priority,
      answerType: question.answerType,
      options:
        question.answerType === "text" || question.answerType === "boolean"
          ? []
          : question.options,
      relatedTempIds: question.relatedTempIds.filter((id) => validTempIds.has(id)),
    });
  }

  // Deterministic safeguard: every unresolved requirement needs at least one
  // question, even if the model returned none for it.
  const coveredTempIds = new Set(questions.flatMap((question) => question.relatedTempIds));
  for (const requirement of requirements) {
    if (requirement.status === "confirmed") continue;
    if (coveredTempIds.has(requirement.tempId)) continue;
    coveredTempIds.add(requirement.tempId);
    const fallbackQuestion: QuestionDraft = {
      question:
        requirement.status === "missing"
          ? `The brief needs information about “${requirement.title}”. What is required here?`
          : requirement.status === "assumption"
            ? `Briefly AI suggested “${requirement.title}” as an assumption. Should it be part of the project?`
            : `Can you clarify “${requirement.title}”? The current idea does not settle the details.`,
      reason:
        requirement.status === "assumption"
          ? "AI suggestions must be confirmed or rejected by the client before they become scope."
          : "This requirement is not fully supported by the client's own words yet.",
      priority: requirement.priority,
      answerType: "text",
      options: [],
      relatedTempIds: [requirement.tempId],
    };
    const fallbackKey = normalizeQuestionText(fallbackQuestion.question);
    if (seenQuestions.has(fallbackKey)) continue;
    seenQuestions.add(fallbackKey);
    questions.push(fallbackQuestion);
  }

  // Highest-priority questions come first so the client answers one at a time
  // in the order that matters most.
  questions.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);

  const analysisContext: AnalysisContext = {
    targetUsers: analysis.targetUsers.length > 0 ? analysis.targetUsers : (input.targetAudience ? [input.targetAudience] : ["Users described in the client's initial idea"]),
    outOfScope: analysis.explicitExclusions,
    technicalConstraints: analysis.constraints,
    dependencies: analysis.integrations,
    acceptanceCriteria: [],
    businessObjective:
      analysis.businessObjective || input.expectedOutcome || `Deliver the outcome described for ${input.title}.`,
    problemStatement:
      analysis.problemStatement || `The client described the need as: “${truncate(input.initialIdea, 500)}”`,
    userRoles: analysis.userRoles,
    userWorkflows: analysis.userWorkflows,
    dataRequirements: analysis.dataRequirements,
    integrations: analysis.integrations,
    exclusions: analysis.explicitExclusions,
    unknowns: analysis.unknowns,
  };

  return { requirements, gaps, questions, analysisContext, stages };
}

// ---------------------------------------------------------------------------
// Answer validation
// ---------------------------------------------------------------------------

export interface AnswerPlanInput {
  question: Question;
  answerStatus: "answered" | "skipped" | "undecided";
  answer: string | null;
  linkedRequirement: Requirement | null;
  requirements: Requirement[];
  validation: Awaited<ReturnType<typeof answerValidationAgent.run>>;
}

export interface RequirementUpdatePlan {
  requirementId: string;
  requirementCode: string;
  before: { status: RequirementStatus; description: string; evidence: string; approvalStatus: ApprovalStatus };
  after: { status: RequirementStatus; description: string; evidence: string; sourceType: SourceType; approvalStatus: ApprovalStatus };
}

export interface AnswerPlan {
  validationStatus: "accepted" | "needs_clarification" | "conflict" | "undecided";
  validationNotes: string;
  interpretation: string;
  contradictions: string[];
  updates: RequirementUpdatePlan[];
  blockedUpdates: Array<{ requirementCode: string; reason: string }>;
  newRequirements: Array<{
    title: string;
    description: string;
    category: RequirementCategory;
    priority: Priority;
    evidence: string;
    sourceType: SourceType;
    status: RequirementStatus;
    confidence: number;
    approvalStatus: ApprovalStatus;
  }>;
  followUpQuestion: AnswerPlanInput["validation"]["followUpQuestion"];
}

/**
 * Turns the Answer Validation Agent output into a deterministic change plan.
 * Approved requirements are never overwritten: any proposed change to them is
 * blocked and converted into a conflict that the client must resolve.
 */
export function planAnswerEffects(input: AnswerPlanInput): AnswerPlan {
  const { question, answerStatus, answer, linkedRequirement, requirements, validation } = input;
  const trimmedAnswer = answer?.trim() ?? "";

  if (answerStatus !== "answered") {
    return {
      validationStatus: "undecided",
      interpretation:
        validation.interpretation ||
        (answerStatus === "skipped"
          ? "The client skipped this question."
          : "The client marked this question as undecided."),
      validationNotes:
        answerStatus === "skipped"
          ? "Skipped by the client. The item stays unresolved in the brief and risk report."
          : "Client is undecided. The item stays unresolved in the brief and risk report.",
      contradictions: [],
      updates: [],
      blockedUpdates: [],
      newRequirements: [],
      followUpQuestion: null,
    };
  }

  const contradictions = validation.contradictions.map((item) => item.description);
  const updates: RequirementUpdatePlan[] = [];
  const blockedUpdates: Array<{ requirementCode: string; reason: string }> = [];

  const byCode = new Map(requirements.map((requirement) => [requirement.code, requirement]));

  const considerUpdate = (
    target: Requirement | null,
    proposedStatus: RequirementStatus,
    proposedDescription: string | null,
    evidence: string,
  ) => {
    if (!target) return;
    const nextDescription = proposedDescription?.trim() || target.description;
    const nextEvidence = evidence.trim() || `Client answer: “${truncate(trimmedAnswer, 300)}”`;
    const changesClassification = proposedStatus !== target.status;
    const changesWording = nextDescription !== target.description;

    if (target.approvalStatus === "approved") {
      if (changesClassification || changesWording) {
        blockedUpdates.push({
          requirementCode: target.code,
          reason:
            "The proposed change would alter a requirement the client already approved. Confirm the conflict explicitly before it is applied.",
        });
      } else {
        // Same classification and wording: keep the approval, refresh evidence only via pending review is not needed.
      }
      return;
    }

    if (!changesClassification && !changesWording && target.evidence === nextEvidence) return;
    updates.push({
      requirementId: target.id,
      requirementCode: target.code,
      before: {
        status: target.status,
        description: target.description,
        evidence: target.evidence,
        approvalStatus: target.approvalStatus,
      },
      after: {
        status: proposedStatus,
        description: nextDescription,
        evidence: nextEvidence,
        sourceType: "client_answer",
        approvalStatus: "pending",
      },
    });
  };

  for (const update of validation.requirementUpdates) {
    const target = byCode.get(update.requirementCode) ?? null;
    considerUpdate(target, update.proposedStatus, update.proposedDescription, update.evidence);
  }

  if (linkedRequirement) {
    const alreadyPlanned = updates.some((item) => item.requirementId === linkedRequirement.id);
    const alreadyBlocked = blockedUpdates.some(
      (item) => item.requirementCode === linkedRequirement.code,
    );
    const explicit = validation.requirementUpdates.find(
      (update) => update.requirementCode === linkedRequirement.code,
    );
    if (!alreadyPlanned && !alreadyBlocked && !explicit) {
      considerUpdate(
        linkedRequirement,
        "confirmed",
        null,
        `Client answer: “${truncate(trimmedAnswer, 300)}”`,
      );
    }
  }

  let validationStatus = validation.validationStatus;
  if (contradictions.length > 0 && validationStatus !== "conflict") {
    validationStatus = "conflict";
  }
  if (blockedUpdates.length > 0) {
    validationStatus = "conflict";
    for (const blocked of blockedUpdates) {
      contradictions.push(blocked.reason);
    }
  }
  // Only a clear, accepted answer may change requirements. Conflicting or
  // uncertain answers never confirm scope silently.
  const appliedUpdates = validationStatus === "accepted" ? updates : [];

  const newRequirements =
    validationStatus !== "accepted"
      ? []
      : validation.newRequirements.map((item) => ({
          title: item.title,
          description: item.description,
          category: item.category,
          priority: item.priority,
          evidence: item.evidence || `Client answer: “${truncate(trimmedAnswer, 300)}”`,
          sourceType: "client_answer" as SourceType,
          status: "confirmed" as RequirementStatus,
          confidence: 0.8,
          approvalStatus: "pending" as ApprovalStatus,
        }));

  let followUpQuestion = validation.followUpQuestion;
  // If the plan turned an otherwise accepted answer into a conflict (for
  // example because it would change an approved requirement), the model's
  // original follow-up may not address the conflict. Use a conflict question.
  if (
    validationStatus === "conflict" &&
    (!followUpQuestion || validation.validationStatus !== "conflict")
  ) {
    followUpQuestion = {
      question: `Your answer conflicts with an earlier decision: ${contradictions[0] ?? "it changes an approved requirement."} Which decision should apply?`,
      reason: "Earlier approved decisions are never overwritten silently. The client must resolve the conflict.",
      priority: question.priority,
      answerType: "text",
      options: [],
    };
  }
  if (validationStatus === "needs_clarification" && !followUpQuestion) {
    followUpQuestion = {
      question: `Can you give more detail for: “${truncate(question.question, 160)}”?`,
      reason: "The answer was too short or vague to update the linked requirement safely.",
      priority: question.priority,
      answerType: "text",
      options: [],
    };
  }

  return {
    validationStatus,
    interpretation: validation.interpretation,
    validationNotes: uniqueStrings([validation.validationNotes, ...contradictions]).join(" "),
    contradictions: uniqueStrings(contradictions),
    updates: appliedUpdates,
    blockedUpdates,
    newRequirements,
    followUpQuestion: validationStatus === "accepted" ? validation.followUpQuestion : followUpQuestion,
  };
}

// ---------------------------------------------------------------------------
// Brief generation and audit
// ---------------------------------------------------------------------------

export interface BriefPipelineInput {
  project: {
    id: string;
    title: string;
    description: string;
    industry: string;
    initialIdea: string;
    businessDomain?: string | null;
    targetAudience?: string | null;
    expectedOutcome?: string | null;
    budget?: string | null;
    timeline?: string | null;
    constraints?: string | null;
    analysisContext?: AnalysisContext | null;
  };
  requirements: Requirement[];
  questions: Question[];
  gaps: GapItem[];
  previousBriefSummary?: string | null;
}

export interface BriefPipelineResult {
  content: BriefContent;
  audit: BriefAudit;
  auditStatus: AuditStatus;
  aiSummary: string;
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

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
    category: requirement.category,
    sourceType: requirement.sourceType,
  };
}

/**
 * Agent 6 runs the narrative generation and self-audit. This function then
 * assembles the final 20-section document from the real database state:
 * requirements, gaps, assumptions, traceability matrix and approval history
 * are deterministic, so no unsupported AI fact can enter those sections.
 */
export async function runBriefPipeline(
  client: StructuredAiClient,
  input: BriefPipelineInput,
): Promise<BriefPipelineResult> {
  const stages: string[] = [];
  const ai = await runAgentStage(briefAuditAgent.stage, stages, () =>
    briefAuditAgent.run(client, {
      project: {
      title: input.project.title,
      description: input.project.description,
      industry: input.project.industry,
      initialIdea: input.project.initialIdea,
      businessDomain: input.project.businessDomain,
      targetAudience: input.project.targetAudience,
      expectedOutcome: input.project.expectedOutcome,
      budget: input.project.budget,
      timeline: input.project.timeline,
      constraints: input.project.constraints,
      targetUsers: input.project.analysisContext?.targetUsers ?? [],
      businessObjective: input.project.analysisContext?.businessObjective ?? "",
      problemStatement: input.project.analysisContext?.problemStatement ?? "",
    },
    requirements: input.requirements.map((requirement) => ({
      code: requirement.code,
      title: requirement.title,
      description: requirement.description,
      category: requirement.category,
      classification: requirement.status,
      approval: requirement.approvalStatus,
      priority: requirement.priority,
      evidence: requirement.evidence,
    })),
    questions: input.questions.map((question) => ({
      question: question.question,
      reason: question.reason,
      status: question.status,
      priority: question.priority,
      answer: question.answer,
    })),
    gaps: input.gaps.map((gap) => ({
      kind: gap.kind,
      title: gap.title,
      description: gap.description,
      severity: gap.severity,
      impact: gap.impact,
      resolution: gap.resolution,
      status: gap.status,
    })),
      previousBriefSummary: input.previousBriefSummary,
    }),
  );

  const active = input.requirements.filter((item) => item.approvalStatus !== "rejected");
  const rejected = input.requirements.filter((item) => item.approvalStatus === "rejected");

  const functional = active
    .filter((item) => item.category === "functional" || item.category === "integration")
    .map(toBriefRequirement);
  const placed = new Set(functional.map((item) => item.id));
  const nonFunctional = active
    .filter((item) => item.category !== "functional" && item.category !== "integration")
    .map(toBriefRequirement);
  nonFunctional.forEach((item) => placed.add(item.id));
  for (const item of active) {
    if (!placed.has(item.id)) functional.push(toBriefRequirement(item));
  }

  const assumptions = active
    .filter((item) => item.status === "assumption")
    .map((item) => ({
      code: item.code,
      text: `${item.title} — ${item.description}`,
      approved: item.approvalStatus === "approved",
      evidence: item.evidence,
    }));

  const unresolvedQuestions = input.questions
    .filter((question) => question.status !== "answered" && question.status !== "resolved")
    .map((question) => ({
      id: question.id,
      question: question.question,
      priority: question.priority,
      status: question.status as QuestionStatus,
      reason: question.reason,
    }));

  const risks: BriefRisk[] = input.gaps.map((gap) => ({
    id: gap.id,
    kind: gap.kind,
    title: gap.title,
    description: gap.description,
    severity: gap.severity,
    mitigation: gap.resolution,
    status: gap.status,
  }));
  if (risks.length === 0) {
    for (const [index, risk] of ai.brief.risks.entries()) {
      risks.push({
        id: `ai-risk-${index + 1}`,
        kind: "risk",
        title: risk.title,
        description: risk.description,
        severity: risk.severity,
        mitigation: "Review with the client before delivery.",
        status: "open",
      });
    }
  }

  const outOfScope = uniqueStrings([
    ...(input.project.analysisContext?.outOfScope ?? []),
    ...ai.brief.outOfScope,
    ...rejected.map((item) => `${item.code} · ${item.title} (rejected by client)`),
  ]);

  const approvalHistory: string[] = [
    ...input.requirements.map(
      (requirement) =>
        `${requirement.code} · ${requirement.title}: classification ${requirement.status}, approval ${requirement.approvalStatus}`,
    ),
    ...input.questions
      .filter((question) => question.status !== "open")
      .map(
        (question) =>
          `Question “${truncate(question.question, 80)}”: ${question.status}${
            question.answer ? ` — “${truncate(question.answer, 160)}”` : ""
          }`,
      ),
  ];

  const traceability = input.requirements.map((requirement) => ({
    code: requirement.code,
    title: requirement.title,
    category: requirement.category,
    classification: requirement.status,
    approval: requirement.approvalStatus,
    sourceType: requirement.sourceType,
    evidence: requirement.evidence,
  }));

  const pendingApprovals = active.filter((item) => item.approvalStatus === "pending").length;
  const unapprovedAssumptions = assumptions.filter((item) => !item.approved).length;
  const unresolvedHighPriorityQuestions = unresolvedQuestions.filter(
    (question) => question.priority === "high",
  ).length;

  const technicalConstraints = uniqueStrings([
    ...ai.brief.technicalRequirements,
    ...ai.brief.constraints,
    ...(input.project.analysisContext?.technicalConstraints ?? []),
    ...(input.project.constraints ? [input.project.constraints] : []),
  ]);
  const dependencies = uniqueStrings([
    ...ai.brief.dependencies,
    ...(input.project.analysisContext?.dependencies ?? []),
    ...input.gaps
      .filter((gap) => gap.kind === "dependency" && gap.status === "open")
      .map((gap) => `${gap.title} (to confirm)`),
  ]);
  const dataRequirements = uniqueStrings([
    ...ai.brief.dataRequirements,
    ...(input.project.analysisContext?.dataRequirements ?? []),
  ]);
  const userRoles = uniqueStrings([
    ...ai.brief.userRoles,
    ...(input.project.analysisContext?.userRoles ?? []),
  ]);
  const userWorkflows = uniqueStrings([
    ...ai.brief.userWorkflows,
    ...(input.project.analysisContext?.userWorkflows ?? []),
  ]);

  const scope = active.map((requirement) => `${requirement.code} · ${requirement.title}`);

  const nonEmptySections: Array<[string, boolean]> = [
    ["Project overview", ai.brief.projectOverview.trim().length > 0],
    ["Business problem", ai.brief.businessProblem.trim().length > 0],
    ["Project objectives", ai.brief.objectives.length > 0],
    ["Target users", ai.brief.targetUsers.length > 0 || (input.project.targetAudience ?? "").trim().length > 0],
    ["Functional requirements", functional.length > 0],
    ["Non-functional requirements", nonFunctional.length > 0],
    ["User roles and permissions", userRoles.length > 0],
    ["User workflows", userWorkflows.length > 0],
    ["Technical and integration requirements", ai.brief.technicalRequirements.length > 0 || ai.brief.integrationRequirements.length > 0],
    ["Data requirements", dataRequirements.length > 0],
    ["Constraints", technicalConstraints.length > 0],
    ["Dependencies", dependencies.length > 0],
    ["Project scope", scope.length > 0],
    ["Out-of-scope items", outOfScope.length > 0],
    ["Risks", risks.length > 0],
    ["Acceptance criteria", ai.brief.acceptanceCriteria.length > 0],
    ["Open questions", unresolvedQuestions.length > 0 || active.every((item) => item.approvalStatus !== "pending")],
    ["Approval history", approvalHistory.length > 0],
    ["Requirement traceability matrix", traceability.length > 0],
  ];
  const missingSections = uniqueStrings([
    ...nonEmptySections.filter(([, present]) => !present).map(([name]) => name),
    ...ai.audit.missingSections,
  ]);

  const unsupportedClaims = uniqueStrings([
    ...active
      .filter((requirement) => requirement.evidence.trim().length === 0)
      .map((requirement) => `${requirement.code} has no source evidence`),
    ...ai.audit.unsupportedClaims,
  ]);

  const recommendations = uniqueStrings([
    ...ai.audit.recommendations,
    ...(pendingApprovals > 0
      ? [`Record a review decision for ${pendingApprovals} requirement${pendingApprovals === 1 ? "" : "s"} still pending approval.`]
      : []),
    ...(unapprovedAssumptions > 0
      ? [`Get explicit client agreement for ${unapprovedAssumptions} unapproved assumption${unapprovedAssumptions === 1 ? "" : "s"}, or remove them from scope.`]
      : []),
    ...(unresolvedHighPriorityQuestions > 0
      ? [`Resolve ${unresolvedHighPriorityQuestions} high-priority open question${unresolvedHighPriorityQuestions === 1 ? "" : "s"} before sharing this brief.`]
      : []),
  ]);

  const blocked = active.length === 0 || functional.length === 0;
  const auditStatus: AuditStatus = blocked
    ? "blocked"
    : missingSections.length > 0 ||
        unsupportedClaims.length > 0 ||
        pendingApprovals > 0 ||
        unapprovedAssumptions > 0 ||
        unresolvedQuestions.length > 0
      ? "needs_review"
      : "pass";

  if (recommendations.length === 0) {
    recommendations.push(
      "All active requirements are approved and no clarifying question is open. The brief is ready for client sign-off.",
    );
  }
  if (auditStatus !== "pass") {
    recommendations.push(
      "Do not treat open items as agreed scope. This brief is a draft until the client explicitly approves the scope and submits it.",
    );
  }

  const completedAt = new Date().toISOString();
  const audit: BriefAudit = {
    missingSections,
    unsupportedClaims,
    unapprovedAssumptions,
    pendingApprovals,
    unresolvedHighPriorityQuestions,
    unresolvedQuestions: unresolvedQuestions.length,
    recommendations,
    checkedAt: completedAt,
  };

  const content: BriefContent = {
    executiveSummary: ai.brief.projectOverview,
    businessObjective:
      ai.brief.objectives.length > 0
        ? ai.brief.objectives.join(" ")
        : input.project.analysisContext?.businessObjective || ai.brief.businessProblem,
    problemStatement: ai.brief.businessProblem,
    targetUsers: uniqueStrings([
      ...ai.brief.targetUsers,
      ...(input.project.analysisContext?.targetUsers ?? []),
    ]).slice(0, 12),
    scope,
    outOfScope,
    functionalRequirements: functional,
    nonFunctionalRequirements: nonFunctional,
    technicalConstraints: uniqueStrings([
      ...technicalConstraints,
      ...ai.brief.integrationRequirements,
    ]),
    dependencies,
    acceptanceCriteria: uniqueStrings([
      ...ai.brief.acceptanceCriteria,
      ...(input.project.analysisContext?.acceptanceCriteria ?? []),
    ]),
    risks,
    assumptions,
    unresolvedQuestions: [
      ...unresolvedQuestions,
      ...ai.brief.openQuestions
        .filter(
          (text) =>
            !unresolvedQuestions.some((question) =>
              question.question.toLowerCase().includes(text.toLowerCase().slice(0, 24)),
            ),
        )
        .map((text, index) => ({
          id: `ai-open-${index + 1}`,
          question: text,
          priority: "medium" as Priority,
          status: "open" as QuestionStatus,
          reason: "Raised by the brief audit. Confirm with the client.",
        })),
    ],
    userRoles,
    userWorkflows,
    dataRequirements,
    approvalHistory,
    traceability,
  };

  return { content, audit, auditStatus, aiSummary: ai.audit.summary };
}
