import type {
  AnswerStatus,
  ApprovalStatus,
  AuditStatus,
  GapKind,
  Priority,
  ProjectStatus,
  QuestionStatus,
  RequirementCategory,
  RequirementStatus,
  Severity,
  SourceType,
  ValidationStatus,
} from "@/types";

export type Tone =
  | "neutral"
  | "violet"
  | "green"
  | "amber"
  | "rose"
  | "sky"
  | "slate";

export interface StatusMeta {
  label: string;
  tone: Tone;
}

export interface RequirementStatusMeta extends StatusMeta {
  description: string;
  bar: string;
}

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  StatusMeta & { description: string }
> = {
  draft: {
    label: "Draft",
    tone: "slate",
    description: "The idea is captured and has not been analysed yet.",
  },
  analyzing: {
    label: "Analyzing",
    tone: "sky",
    description: "The idea is being turned into requirements.",
  },
  clarification_required: {
    label: "Clarification needed",
    tone: "amber",
    description: "Open questions need client answers before the brief can be final.",
  },
  awaiting_client_review: {
    label: "Awaiting client review",
    tone: "violet",
    description: "Review approvals, generate the brief, and submit it when ready.",
  },
  ready_for_submission: {
    label: "Ready to submit",
    tone: "sky",
    description: "The brief is ready. Submit it for developer review.",
  },
  submitted_for_review: {
    label: "Submitted for review",
    tone: "sky",
    description: "A developer is reviewing the submitted project.",
  },
  developer_clarification_required: {
    label: "Developer clarification needed",
    tone: "amber",
    description: "A developer asked for clarification. Respond to return it to the queue.",
  },
  accepted: {
    label: "Handover accepted",
    tone: "green",
    description: "A developer accepted the handover.",
  },
  rejected: {
    label: "Handover rejected",
    tone: "rose",
    description: "A developer rejected the handover. Review the reason and revise.",
  },
  in_development: {
    label: "In development",
    tone: "sky",
    description: "A developer is implementing the project.",
  },
  completed: {
    label: "Completed",
    tone: "green",
    description: "The project implementation is complete.",
  },
  archived: {
    label: "Archived",
    tone: "slate",
    description: "The project is archived and read-only.",
  },
};

export const REQUIREMENT_STATUS_META: Record<
  RequirementStatus,
  RequirementStatusMeta
> = {
  confirmed: {
    label: "Confirmed",
    tone: "green",
    description: "Stated in the initial idea or in a client answer.",
    bar: "bg-emerald-400",
  },
  unclear: {
    label: "Unclear",
    tone: "amber",
    description: "Mentioned, but the detail is not decided yet.",
    bar: "bg-amber-400",
  },
  assumption: {
    label: "Assumption",
    tone: "violet",
    description: "Added as an AI suggestion. It is not confirmed.",
    bar: "bg-violet-400",
  },
  missing: {
    label: "Missing",
    tone: "rose",
    description: "Needed for a complete brief, but not stated yet.",
    bar: "bg-rose-400",
  },
};

export const APPROVAL_STATUS_META: Record<ApprovalStatus, StatusMeta> = {
  pending: { label: "Pending review", tone: "amber" },
  approved: { label: "Approved", tone: "green" },
  rejected: { label: "Rejected", tone: "rose" },
  not_required: { label: "Not required", tone: "slate" },
};

export const PRIORITY_META: Record<Priority, StatusMeta> = {
  high: { label: "High", tone: "rose" },
  medium: { label: "Medium", tone: "amber" },
  low: { label: "Low", tone: "slate" },
};

export const QUESTION_STATUS_META: Record<QuestionStatus, StatusMeta> = {
  open: { label: "Open", tone: "sky" },
  answered: { label: "Answered", tone: "green" },
  skipped: { label: "Skipped", tone: "slate" },
  undecided: { label: "Undecided", tone: "amber" },
  resolved: { label: "Resolved", tone: "green" },
};

export const ANSWER_STATUS_META: Record<AnswerStatus, StatusMeta> = {
  answered: { label: "Answered", tone: "green" },
  skipped: { label: "Skipped", tone: "slate" },
  undecided: { label: "Undecided", tone: "amber" },
};

export const VALIDATION_STATUS_META: Record<ValidationStatus, StatusMeta> = {
  pending: { label: "Pending validation", tone: "amber" },
  accepted: { label: "Validated", tone: "green" },
  needs_clarification: { label: "Needs clarification", tone: "amber" },
  conflict: { label: "Conflict", tone: "rose" },
  undecided: { label: "Undecided", tone: "amber" },
};

export const REQUIREMENT_CATEGORY_LABELS: Record<RequirementCategory, string> = {
  functional: "Functional",
  non_functional: "Non-functional",
  business: "Business",
  constraint: "Constraint",
  integration: "Integration",
  security: "Security",
  performance: "Performance",
  usability: "Usability",
  other: "Other",
};

export const REQUIREMENT_CATEGORIES = Object.keys(
  REQUIREMENT_CATEGORY_LABELS,
) as RequirementCategory[];

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  initial_input: "Initial idea",
  client_answer: "Client answer",
  ai_inference: "AI inference",
  analyst: "Analyst note",
};

export const GAP_KIND_META: Record<GapKind, StatusMeta> = {
  missing_information: { label: "Missing information", tone: "rose" },
  ambiguity: { label: "Ambiguity", tone: "amber" },
  contradiction: { label: "Contradiction", tone: "violet" },
  dependency: { label: "Dependency", tone: "sky" },
  risk: { label: "Risk", tone: "rose" },
};

export const GAP_KINDS = Object.keys(GAP_KIND_META) as GapKind[];

export const SEVERITY_META: Record<Severity, StatusMeta> = {
  critical: { label: "Critical", tone: "rose" },
  high: { label: "High", tone: "rose" },
  medium: { label: "Medium", tone: "amber" },
  low: { label: "Low", tone: "slate" },
};

export const USER_ROLE_LABELS: Record<string, string> = {
  client: "Client",
  developer: "Developer",
  admin: "Admin",
};

export const PROJECT_MEMBER_ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  editor: "Editor",
  viewer: "Viewer",
};

export const AUDIT_STATUS_META: Record<AuditStatus, StatusMeta> = {
  pass: { label: "Audit passed", tone: "green" },
  needs_review: { label: "Needs review", tone: "amber" },
  blocked: { label: "Blocked", tone: "rose" },
};

export const INDUSTRY_OPTIONS = [
  "Retail & E-commerce",
  "SaaS & Technology",
  "Healthcare & Wellness",
  "Education & Training",
  "Professional Services",
  "Hospitality & Food",
  "Construction & Field Services",
  "Non-profit & Community",
  "Other",
] as const;

export const PRIORITY_ORDER: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};
