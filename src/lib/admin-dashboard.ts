import type { AdminProjectSummary } from "@/types";

export interface AdminProjectCountable {
  status: AdminProjectSummary["status"];
  assignedDeveloperId?: string | null;
}

export interface AdminProjectCounts {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  unassigned: number;
}

/**
 * Project status buckets shown on the admin dashboard.
 *
 * - Pending: submitted and waiting for a review decision.
 * - In progress: handover accepted, or implementation has started.
 * - Completed: implementation is complete.
 *
 * Other statuses (draft, clarification_required, awaiting_client_review,
 * ready_for_submission, rejected, archived) are neither pending, in progress
 * nor completed. Every project is counted at most once across these buckets.
 * "Unassigned" is a separate filter for projects with no assigned developer.
 */
export function countAdminProjects(projects: AdminProjectCountable[]): AdminProjectCounts {
  const counts: AdminProjectCounts = {
    total: projects.length,
    pending: 0,
    inProgress: 0,
    completed: 0,
    unassigned: 0,
  };

  for (const project of projects) {
    if (project.status === "submitted_for_review") {
      counts.pending += 1;
    } else if (project.status === "accepted" || project.status === "in_development") {
      counts.inProgress += 1;
    } else if (project.status === "completed") {
      counts.completed += 1;
    }

    if (!project.assignedDeveloperId) {
      counts.unassigned += 1;
    }
  }

  return counts;
}
