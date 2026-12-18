import type { ProjectMemberRole, ProjectStatus, UserRole } from "@/types";

/**
 * Canonical project status state machine. This file is shared by the API
 * routes, the demo service and the automated tests. The database trigger
 * `enforce_project_status_transition` enforces the same rules server-side.
 */
export const PROJECT_STATUSES: ProjectStatus[] = [
  "draft",
  "analyzing",
  "clarification_required",
  "awaiting_client_review",
  "ready_for_submission",
  "submitted_for_review",
  "developer_clarification_required",
  "accepted",
  "rejected",
  "in_development",
  "completed",
  "archived",
];

const ALL_EDGES: Record<ProjectStatus, ProjectStatus[]> = {
  draft: ["analyzing", "archived"],
  analyzing: ["draft", "clarification_required", "awaiting_client_review"],
  clarification_required: ["awaiting_client_review"],
  awaiting_client_review: ["clarification_required", "ready_for_submission", "submitted_for_review"],
  ready_for_submission: ["awaiting_client_review", "submitted_for_review"],
  submitted_for_review: [
    "developer_clarification_required",
    "accepted",
    "rejected",
    "archived",
  ],
  developer_clarification_required: ["submitted_for_review", "accepted", "rejected", "archived"],
  accepted: ["in_development", "archived"],
  rejected: ["awaiting_client_review", "archived"],
  in_development: ["completed", "archived"],
  completed: ["archived"],
  archived: [],
};

const CLIENT_EDGES = new Set<string>([
  "draft->analyzing",
  "draft->archived",
  "analyzing->clarification_required",
  "analyzing->awaiting_client_review",
  "analyzing->draft",
  "clarification_required->awaiting_client_review",
  "awaiting_client_review->clarification_required",
  "awaiting_client_review->ready_for_submission",
  "awaiting_client_review->submitted_for_review",
  "ready_for_submission->awaiting_client_review",
  "ready_for_submission->submitted_for_review",
  "developer_clarification_required->submitted_for_review",
  "rejected->awaiting_client_review",
]);

const DEVELOPER_EDGES = new Set<string>([
  "submitted_for_review->developer_clarification_required",
  "submitted_for_review->accepted",
  "submitted_for_review->rejected",
  "submitted_for_review->archived",
  "developer_clarification_required->accepted",
  "developer_clarification_required->rejected",
  "developer_clarification_required->archived",
  "rejected->archived",
  "accepted->in_development",
  "accepted->archived",
  "in_development->completed",
  "in_development->archived",
  "completed->archived",
]);

export const HANDOVER_STATUSES: ProjectStatus[] = [
  "submitted_for_review",
  "developer_clarification_required",
  "accepted",
  "rejected",
  "in_development",
  "completed",
  "archived",
];

export function isHandoverStatus(status: ProjectStatus): boolean {
  return HANDOVER_STATUSES.includes(status);
}

export interface TransitionActor {
  systemRole: UserRole;
  projectRole?: ProjectMemberRole | null;
  /** True for trusted server-side system operations (migrations/jobs). */
  system?: boolean;
}

export type TransitionResult =
  | { ok: true }
  | { ok: false; code: "INVALID_TRANSITION" | "FORBIDDEN"; message: string };

export function canTransition(
  from: ProjectStatus,
  to: ProjectStatus,
  actor: TransitionActor,
): TransitionResult {
  if (from === to) return { ok: true };
  const edge = `${from}->${to}`;

  if (!ALL_EDGES[from]?.includes(to)) {
    return {
      ok: false,
      code: "INVALID_TRANSITION",
      message: `Status cannot change from ${from} to ${to}.`,
    };
  }

  if (actor.system) return { ok: true };

  if (actor.systemRole === "admin" || actor.systemRole === "developer") {
    if (DEVELOPER_EDGES.has(edge)) return { ok: true };
    // Admins can archive analyst-stage projects; developers cannot.
    if (actor.systemRole === "admin" && to === "archived") return { ok: true };
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Only developers or admins can make this transition.",
    };
  }

  if (
    !actor.projectRole ||
    (actor.projectRole !== "owner" && actor.projectRole !== "editor")
  ) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "You do not have permission to change this project's status.",
    };
  }

  if (CLIENT_EDGES.has(edge)) return { ok: true };

  return {
    ok: false,
    code: "FORBIDDEN",
    message: "Clients cannot make this transition.",
  };
}

/** Next client-facing status derived from the review state. */
export function deriveClientStatus(input: {
  openQuestions: number;
  latestBriefAudit: "pass" | "needs_review" | "blocked" | null;
  hasUnreviewedRequirements: boolean;
  briefCount: number;
}): ProjectStatus {
  if (input.openQuestions > 0) return "clarification_required";
  if (input.latestBriefAudit === "pass" && !input.hasUnreviewedRequirements) {
    return "awaiting_client_review";
  }
  if (input.briefCount > 0 && !input.hasUnreviewedRequirements) {
    return "awaiting_client_review";
  }
  return "awaiting_client_review";
}
