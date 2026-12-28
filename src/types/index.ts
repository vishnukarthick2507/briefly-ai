export type ProjectStatus =
  | "draft"
  | "analyzing"
  | "clarification_required"
  | "awaiting_client_review"
  | "ready_for_submission"
  | "submitted_for_review"
  | "developer_clarification_required"
  | "accepted"
  | "rejected"
  | "in_development"
  | "completed"
  | "archived";

export type UserRole = "client" | "developer" | "admin";
export type ProjectMemberRole = "owner" | "editor" | "viewer";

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
  confidence?: number | null;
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

export interface AnswerRecord {
  id: string;
  questionId: string;
  answer: string | null;
  answerStatus: AnswerStatus;
  validationStatus: ValidationStatus;
  validationNotes: string | null;
  createdAt: string;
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
  category?: RequirementCategory;
  sourceType?: SourceType;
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

export interface TraceabilityRow {
  code: string;
  title: string;
  category: RequirementCategory;
  classification: RequirementStatus;
  approval: ApprovalStatus;
  sourceType: SourceType;
  evidence: string;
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
  // Added for the full 20-section brief. Optional so older saved briefs render.
  userRoles?: string[];
  userWorkflows?: string[];
  dataRequirements?: string[];
  approvalHistory?: string[];
  traceability?: TraceabilityRow[];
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
  createdBy?: string | null;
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
  | "brief_audited"
  | "brief_submitted"
  | "clarification_requested"
  | "clarification_responded"
  | "handover_accepted"
  | "handover_rejected"
  | "developer_assigned"
  | "status_changed"
  | "member_invited"
  | "member_removed";

export interface ActivityEvent {
  id: string;
  projectId: string;
  type: ActivityType | string;
  title: string;
  detail: string;
  createdAt: string;
  actorName?: string | null;
}

export interface AnalysisContext {
  targetUsers: string[];
  outOfScope: string[];
  technicalConstraints: string[];
  dependencies: string[];
  acceptanceCriteria: string[];
  businessObjective: string;
  problemStatement: string;
  userRoles?: string[];
  userWorkflows?: string[];
  dataRequirements?: string[];
  integrations?: string[];
  exclusions?: string[];
  unknowns?: string[];
}

export interface ProjectSubmission {
  id: string;
  projectId: string;
  submittedBy: string;
  submittedByName?: string | null;
  briefId: string;
  briefVersion: number;
  checklist: {
    briefReviewed?: boolean;
    unresolvedUnderstood?: boolean;
    scopeConfirmed?: boolean;
  };
  decision: "accepted" | "rejected" | null;
  decisionReason: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  createdAt: string;
}

export interface DeveloperClarification {
  id: string;
  projectId: string;
  requestedBy: string;
  requestedByName?: string | null;
  subject: string;
  message: string;
  status: "open" | "responded" | "closed";
  createdAt: string;
  respondedAt: string | null;
  responses: Array<{
    id: string;
    message: string;
    respondedBy: string;
    respondedByName?: string | null;
    createdAt: string;
  }>;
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
  // Extended profile fields (all optional; clients never have to fill them).
  businessDomain?: string | null;
  targetAudience?: string | null;
  expectedOutcome?: string | null;
  budget?: string | null;
  timeline?: string | null;
  constraints?: string | null;
  // Submission and handover state.
  submittedAt?: string | null;
  submittedBriefVersion?: number | null;
  submission?: ProjectSubmission | null;
  clarifications?: DeveloperClarification[];
  assignedDeveloperId?: string | null;
  assignedDeveloperName?: string | null;
  assignedAt?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
}

export interface CreateProjectInput {
  title: string;
  description: string;
  industry: string;
  initialIdea: string;
  businessDomain?: string;
  targetAudience?: string;
  expectedOutcome?: string;
  budget?: string;
  timeline?: string;
  constraints?: string;
}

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

export interface SubmitProjectInput {
  briefReviewed: boolean;
  unresolvedUnderstood: boolean;
  scopeConfirmed: boolean;
}

export type ReviewDecision = "approved" | "rejected" | "pending";

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  name: string;
  email: string;
  role: ProjectMemberRole;
  createdAt: string;
}

export interface DeveloperNote {
  id: string;
  projectId: string;
  authorId: string;
  authorName?: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  projectId: string | null;
  actorId: string | null;
  actorName?: string | null;
  actorRole: string | null;
  eventType: string;
  title: string;
  detail: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminProjectSummary {
  id: string;
  title: string;
  description: string;
  industry: string;
  status: ProjectStatus;
  ownerName: string;
  ownerEmail: string;
  assignedDeveloperId: string | null;
  assignedDeveloperName: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  briefVersion: number | null;
  openClarifications: number;
  latestDecision: "accepted" | "rejected" | null;
}

export interface AdminProjectDetail {
  summary: AdminProjectSummary;
  project: Project;
  client: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    createdAt?: string;
  };
  submissions: ProjectSubmission[];
  clarifications: DeveloperClarification[];
  notes: DeveloperNote[];
  audit: AuditEvent[];
  members: ProjectMember[];
}
