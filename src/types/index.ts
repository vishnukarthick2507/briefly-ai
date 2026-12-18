export type ProjectStatus =
  | "draft"
  | "analyzing"
  | "clarification"
  | "ready_for_brief"
  | "completed";

export type RequirementCategory =
  | "functional"
  | "non_functional"
  | "business"
  | "constraint"
  | "integration"
  | "security"
  | "performance"
  | "usability"
  | "other";

export type RequirementStatus = "confirmed" | "missing" | "unclear" | "assumption";

export type SourceType =
  | "initial_input"
  | "client_answer"
  | "ai_inference"
  | "analyst";

export type ApprovalStatus = "pending" | "approved" | "rejected" | "not_required";

export type Priority = "high" | "medium" | "low";

export interface Requirement {
  id: string;
  projectId: string;
  code: string;
  title: string;
  description: string;
  category: RequirementCategory;
  status: RequirementStatus;
  evidence: string;
  sourceType: SourceType;
  approvalStatus: ApprovalStatus;
  priority: Priority;
  createdAt: string;
  updatedAt: string;
}

export type QuestionStatus = "open" | "answered" | "skipped" | "undecided" | "resolved";
export type AnswerStatus = "answered" | "skipped" | "undecided";
export type AnswerType = "text" | "single_choice" | "multi_choice" | "boolean";
export type ValidationStatus =
  | "pending"
  | "accepted"
  | "needs_clarification"
  | "conflict"
  | "undecided";

export interface Question {
  id: string;
  projectId: string;
  requirementId: string | null;
  question: string;
  reason: string;
  priority: Priority;
  answerType: AnswerType;
  options: string[];
  status: QuestionStatus;
  answer: string | null;
  answerStatus: AnswerStatus | null;
  validationStatus: ValidationStatus | null;
  validationNotes: string | null;
  answeredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type GapKind =
  | "missing_information"
  | "ambiguity"
  | "contradiction"
  | "dependency"
  | "risk";

export type Severity = "critical" | "high" | "medium" | "low";

export interface GapItem {
  id: string;
  projectId: string;
  kind: GapKind;
  title: string;
  description: string;
  severity: Severity;
  impact: string;
  resolution: string;
  requirementIds: string[];
  status: "open" | "resolved";
}

export type AuditStatus = "pass" | "needs_review" | "blocked";

export interface BriefRequirement {
  id: string;
  code: string;
  title: string;
  description: string;
  status: RequirementStatus;
  approvalStatus: ApprovalStatus;
  priority: Priority;
  evidence: string;
}

export interface BriefRisk {
  id: string;
  kind: GapKind;
  title: string;
  description: string;
  severity: Severity;
  mitigation: string;
  status: "open" | "resolved";
}

export interface BriefAssumption {
  code: string;
  text: string;
  approved: boolean;
  evidence: string;
}

export interface BriefOpenQuestion {
  id: string;
  question: string;
  priority: Priority;
  status: QuestionStatus;
  reason: string;
}

export interface BriefContent {
  executiveSummary: string;
  businessObjective: string;
  problemStatement: string;
  targetUsers: string[];
  scope: string[];
  outOfScope: string[];
  functionalRequirements: BriefRequirement[];
  nonFunctionalRequirements: BriefRequirement[];
  technicalConstraints: string[];
  dependencies: string[];
  acceptanceCriteria: string[];
  risks: BriefRisk[];
  assumptions: BriefAssumption[];
  unresolvedQuestions: BriefOpenQuestion[];
}

export interface BriefAudit {
  missingSections: string[];
  unsupportedClaims: string[];
  unapprovedAssumptions: number;
  pendingApprovals: number;
  unresolvedHighPriorityQuestions: number;
  unresolvedQuestions: number;
  recommendations: string[];
  checkedAt: string;
}

export interface Brief {
  id: string;
  projectId: string;
  version: number;
  content: BriefContent;
  auditStatus: AuditStatus;
  audit: BriefAudit;
  createdAt: string;
}

export type ActivityType =
  | "project_created"
  | "analysis_completed"
  | "answer_submitted"
  | "question_skipped"
  | "question_undecided"
  | "requirement_approved"
  | "requirement_rejected"
  | "requirement_reopened"
  | "requirement_edited"
  | "brief_generated"
  | "brief_audited";

export interface ActivityEvent {
  id: string;
  projectId: string;
  type: ActivityType;
  title: string;
  detail: string;
  createdAt: string;
}

/**
 * Frontend-only brief context. In the mock service this is produced by the
 * analysis step and used when generating a brief. A future backend adapter
 * can persist it through the brief/analysis API without changing the UI.
 */
export interface AnalysisContext {
  targetUsers: string[];
  outOfScope: string[];
  technicalConstraints: string[];
  dependencies: string[];
  acceptanceCriteria: string[];
  businessObjective: string;
  problemStatement: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  industry: string;
  initialIdea: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  requirements: Requirement[];
  questions: Question[];
  gaps: GapItem[];
  briefs: Brief[];
  activity: ActivityEvent[];
  analysisContext?: AnalysisContext;
}

export interface CreateProjectInput {
  title: string;
  description: string;
  industry: string;
  initialIdea: string;
}

/**
 * Only wording fields can be edited by an analyst. Classification, evidence
 * and source always stay tied to what the client actually said.
 */
export interface RequirementEdit {
  title: string;
  description: string;
  category: RequirementCategory;
  priority: Priority;
}

export interface AnswerInput {
  answerStatus: AnswerStatus;
  answer: string | null;
}

export type ReviewDecision = "approved" | "rejected" | "pending";
