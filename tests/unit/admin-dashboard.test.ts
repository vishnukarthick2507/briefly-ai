import { describe, expect, it } from "vitest";
import { countAdminProjects } from "@/lib/admin-dashboard";
import type { ProjectStatus } from "@/types";

function project(status: ProjectStatus, assignedDeveloperId: string | null = null) {
  return { status, assignedDeveloperId };
}

describe("countAdminProjects", () => {
  it("returns zero counts for an empty project list", () => {
    expect(countAdminProjects([])).toEqual({
      total: 0,
      pending: 0,
      inProgress: 0,
      completed: 0,
      unassigned: 0,
    });
  });

  it("counts submitted_for_review projects as pending", () => {
    const counts = countAdminProjects([
      project("submitted_for_review"),
      project("submitted_for_review", "dev-1"),
    ]);

    expect(counts).toEqual({
      total: 2,
      pending: 2,
      inProgress: 0,
      completed: 0,
      unassigned: 1,
    });
  });

  it("counts accepted and in_development projects as in progress", () => {
    const counts = countAdminProjects([
      project("accepted", "dev-1"),
      project("in_development", "dev-2"),
    ]);

    expect(counts).toEqual({
      total: 2,
      pending: 0,
      inProgress: 2,
      completed: 0,
      unassigned: 0,
    });
  });

  it("counts only completed projects as completed", () => {
    const counts = countAdminProjects([
      project("completed", "dev-1"),
      project("accepted", "dev-2"),
    ]);

    expect(counts).toEqual({
      total: 2,
      pending: 0,
      inProgress: 1,
      completed: 1,
      unassigned: 0,
    });
  });

  it("counts every project without an assigned developer as unassigned", () => {
    const counts = countAdminProjects([
      project("draft"),
      project("submitted_for_review"),
      project("in_development", "dev-1"),
    ]);

    expect(counts.unassigned).toBe(2);
    expect(counts.total).toBe(3);
  });

  it("does not put a project into more than one status bucket", () => {
    const statuses: ProjectStatus[] = [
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
    const projects = statuses.map((status) => project(status, "dev-1"));

    const counts = countAdminProjects(projects);

    expect(counts.total).toBe(statuses.length);
    expect(counts.pending).toBe(1);
    expect(counts.inProgress).toBe(2);
    expect(counts.completed).toBe(1);
    expect(counts.pending + counts.inProgress + counts.completed).toBeLessThanOrEqual(counts.total);
  });

  it("counts multiple projects with different statuses in one pass", () => {
    const counts = countAdminProjects([
      project("submitted_for_review"),
      project("submitted_for_review", "dev-1"),
      project("accepted", "dev-2"),
      project("in_development", "dev-2"),
      project("completed", "dev-3"),
      project("completed"),
      project("archived"),
      project("rejected"),
      project("draft"),
    ]);

    expect(counts).toEqual({
      total: 9,
      pending: 2,
      inProgress: 2,
      completed: 2,
      unassigned: 5,
    });
  });
});
