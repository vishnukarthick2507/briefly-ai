import type {
  ActivityEvent,
  ActivityType,
  AnswerInput,
  BriefAudit,
  CreateProjectInput,
  Project,
  ProjectSubmission,
  Requirement,
  RequirementEdit,
  ReviewDecision,
  SubmitProjectInput,
} from "@/types";
import { cloneData, makeId, truncate } from "@/lib/utils";
import { analyzeIdea } from "@/lib/mock-data/mock-analysis";
import { seedProjects } from "@/lib/mock-data/projects";
import { createNextBrief } from "@/lib/mock-data/brief-builder";
import type { ProjectService, UpdateProjectInput } from "@/lib/services/project-service";

/**
 * Mock data lives only in this browser. It is not stored in Supabase and is
 * never sent to a server. The "briefly-ai" prefix keeps it separate from other
 * local demos on the same origin.
 */
export const WORKSPACE_STORAGE_KEY = "briefly-ai:workspace:v1";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

function readProjects(): Project[] {
  if (typeof window === "undefined") return cloneData(seedProjects);
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (raw === null) return cloneData(seedProjects);
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return cloneData(seedProjects);
    return parsed as Project[];
  } catch {
    return cloneData(seedProjects);
  }
}

function writeProjects(projects: Project[]): void {
  if (typeof window === "undefined") {
    throw new Error("The demo workspace can only be saved in a browser.");
  }
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    throw new Error(
      "The browser could not save this change. Storage may be full or blocked.",
    );
  }
}

function getProjectOrThrow(projects: Project[], projectId: string): Project {
  const project = projects.find((item) => item.id === projectId);
  if (!project) {
    throw new Error("This project no longer exists in the local workspace.");
  }
  return project;
}

function makeActivity(
  project: Project,
  type: ActivityType,
  title: string,
  detail: string,
  createdAt: string,
): ActivityEvent {
  return {
    id: makeId("act"),
    projectId: project.id,
    type,
    title,
    detail,
    createdAt,
  };
}

function activeRequirements(project: Project): Requirement[] {
  return project.requirements.filter(
    (requirement) => requirement.approvalStatus !== "rejected",
  );
}

/**
 * Status is derived from the actual review and clarification state. A project
 * becomes complete only when the latest brief passed its audit and every
 * remaining active requirement is settled.
 */
function deriveProjectStatus(project: Project): Project["status"] {
  const active = activeRequirements(project);
  const latestBrief = project.briefs[0];
  const hasOpenQuestions = project.questions.some((question) => question.status === "open");
  const allActiveSettled = active.every((requirement) =>
    ["approved", "rejected", "not_required"].includes(requirement.approvalStatus),
  );

  if (latestBrief?.auditStatus === "pass" && allActiveSettled) return "completed";
  if (hasOpenQuestions) return "clarification_required";
  if (latestBrief?.auditStatus === "pass") return "awaiting_client_review";
  return "awaiting_client_review";
}

function auditSummary(audit: BriefAudit, status: string): string {
  const issues: string[] = [];
  if (audit.pendingApprovals > 0) {
    issues.push(
      `${audit.pendingApprovals} pending approval${audit.pendingApprovals === 1 ? "" : "s"}`,
    );
  }
  if (audit.unapprovedAssumptions > 0) {
    issues.push(
      `${audit.unapprovedAssumptions} unapproved assumption${audit.unapprovedAssumptions === 1 ? "" : "s"}`,
    );
  }
  if (audit.unresolvedHighPriorityQuestions > 0) {
    issues.push(
      `${audit.unresolvedHighPriorityQuestions} open high-priority question${audit.unresolvedHighPriorityQuestions === 1 ? "" : "s"}`,
    );
  }
  if (audit.unresolvedQuestions > audit.unresolvedHighPriorityQuestions) {
    const lower = audit.unresolvedQuestions - audit.unresolvedHighPriorityQuestions;
    issues.push(`${lower} other unresolved question${lower === 1 ? "" : "s"}`);
  }
  if (audit.missingSections.length > 0) {
    issues.push(`${audit.missingSections.length} missing section${audit.missingSections.length === 1 ? "" : "s"}`);
  }
  const label = status === "pass" ? "passed" : status === "blocked" ? "blocked" : "needs review";
  if (issues.length === 0) {
    return `Audit result: ${label}. Every active requirement is approved and no question is open.`;
  }
  return `Audit result: ${label}. ${issues.join(", ")}.`;
}

function cloneProject(project: Project): Project {
  return cloneData(project);
}

export const mockProjectService: ProjectService = {
  async listProjects() {
    await wait(260);
    return sortProjects(readProjects()).map(cloneProject);
  },

  async getProject(id) {
    await wait(120);
    const project = readProjects().find((item) => item.id === id);
    return project ? cloneProject(project) : null;
  },

  async createProject(input: CreateProjectInput) {
    await wait(900);
    const projects = readProjects();
    const createdAt = nowIso();
    const projectId = makeId("prj");
    const analysis = analyzeIdea(
      {
        title: input.title.trim(),
        description: input.description.trim(),
        industry: input.industry,
        initialIdea: input.initialIdea.trim(),
      },
      projectId,
      createdAt,
      makeId,
    );

    const project: Project = {
      id: projectId,
      title: input.title.trim(),
      description: input.description.trim(),
      industry: input.industry,
      initialIdea: input.initialIdea.trim(),
      status: "clarification_required",
      createdAt,
      updatedAt: createdAt,
      requirements: analysis.requirements,
      questions: analysis.questions,
      gaps: analysis.gaps,
      briefs: [],
      analysisContext: analysis.analysisContext,
      activity: [
        makeActivity(
          { id: projectId } as Project,
          "analysis_completed",
          "Analysis completed",
          `${analysis.requirements.length} requirements extracted. ${analysis.questions.length} clarification questions generated.`,
          createdAt,
        ),
        makeActivity(
          { id: projectId } as Project,
          "project_created",
          "Project created",
          "Initial idea captured and analysed with the local mock analyser.",
          createdAt,
        ),
      ],
    };

    project.status = deriveProjectStatus(project);
    writeProjects(sortProjects([project, ...projects]));
    return cloneProject(project);
  },

  async analyzeProject(projectId: string) {
    await wait(200);
    const projects = readProjects();
    const project = getProjectOrThrow(projects, projectId);
    if (project.requirements.length > 0 || project.questions.length > 0) {
      throw new Error("This project already has analysis results.");
    }
    throw new Error(
      "Analysis retry needs the Gemini service. Demo projects are analyzed in the browser.",
    );
  },

  async submitProject(projectId: string, input: SubmitProjectInput) {
    await wait(420);
    const projects = readProjects();
    const project = getProjectOrThrow(projects, projectId);
    const brief = project.briefs[0];
    if (!brief) throw new Error("Generate a brief before submitting.");
    if (!input.briefReviewed || !input.unresolvedUnderstood || !input.scopeConfirmed) {
      throw new Error("Confirm all three checklist items before submitting.");
    }
    const now = nowIso();
    const submission: ProjectSubmission = {
      id: makeId("sub"),
      projectId: project.id,
      submittedBy: "demo-user",
      submittedByName: "Demo client",
      briefId: brief.id,
      briefVersion: brief.version,
      checklist: {
        briefReviewed: input.briefReviewed,
        unresolvedUnderstood: input.unresolvedUnderstood,
        scopeConfirmed: input.scopeConfirmed,
      },
      decision: null,
      decisionReason: null,
      decidedBy: null,
      decidedAt: null,
      createdAt: now,
    };
    project.submission = submission;
    project.status = "submitted_for_review";
    project.updatedAt = now;
    project.activity.unshift(
      makeActivity(
        project,
        "brief_submitted",
        "Project submitted for review",
        `Brief v${brief.version} submitted to the developer queue.`,
        now,
      ),
    );
    writeProjects(sortProjects(projects));
    return cloneProject(project);
  },

  async updateRequirement(
    projectId: string,
    requirementId: string,
    edit: RequirementEdit,
  ) {
    await wait(360);
    const projects = readProjects();
    const project = getProjectOrThrow(projects, projectId);
    const requirement = project.requirements.find((item) => item.id === requirementId);
    if (!requirement) throw new Error("This requirement no longer exists.");

    const now = nowIso();
    requirement.title = edit.title.trim();
    requirement.description = edit.description.trim();
    requirement.category = edit.category;
    requirement.priority = edit.priority;
    requirement.updatedAt = now;
    project.updatedAt = now;
    project.activity.unshift(
      makeActivity(
        project,
        "requirement_edited",
        "Requirement wording updated",
        `${requirement.code} · ${requirement.title}. Classification and evidence were not changed.`,
        now,
      ),
    );
    project.status = deriveProjectStatus(project);
    writeProjects(sortProjects(projects));
    return cloneProject(project);
  },

  async reviewRequirement(
    projectId: string,
    requirementId: string,
    decision: ReviewDecision,
  ) {
    await wait(420);
    const projects = readProjects();
    const project = getProjectOrThrow(projects, projectId);
    const requirement = project.requirements.find((item) => item.id === requirementId);
    if (!requirement) throw new Error("This requirement no longer exists.");

    if (requirement.status === "missing" && decision !== "pending") {
      throw new Error(
        "A missing requirement cannot be approved or rejected. Capture the client answer first.",
      );
    }
    if (requirement.approvalStatus === decision) {
      return cloneProject(project);
    }

    const now = nowIso();
    requirement.approvalStatus = decision;
    requirement.updatedAt = now;
    project.updatedAt = now;

    if (decision === "approved") {
      project.activity.unshift(
        makeActivity(
          project,
          "requirement_approved",
          "Requirement approved",
          `${requirement.code} · ${requirement.title}`,
          now,
        ),
      );
    } else if (decision === "rejected") {
      project.activity.unshift(
        makeActivity(
          project,
          "requirement_rejected",
          "Requirement rejected",
          `${requirement.code} · ${requirement.title}. Excluded from the brief.`,
          now,
        ),
      );
    } else {
      project.activity.unshift(
        makeActivity(
          project,
          "requirement_reopened",
          "Requirement returned to review",
          `${requirement.code} · ${requirement.title}. Approval reset to pending.`,
          now,
        ),
      );
    }

    project.status = deriveProjectStatus(project);
    writeProjects(sortProjects(projects));
    return cloneProject(project);
  },

  async answerQuestion(projectId: string, questionId: string, input: AnswerInput) {
    await wait(560);
    const projects = readProjects();
    const project = getProjectOrThrow(projects, projectId);
    const question = project.questions.find((item) => item.id === questionId);
    if (!question) throw new Error("This question no longer exists.");

    const answer = input.answer?.trim() ?? "";
    if (input.answerStatus === "answered" && answer.length === 0) {
      throw new Error("Write an answer before submitting.");
    }

    const now = nowIso();
    question.answerStatus = input.answerStatus;
    question.status = input.answerStatus;
    question.answer = input.answerStatus === "answered" ? answer : null;
    question.answeredAt = now;
    question.updatedAt = now;

    if (input.answerStatus === "answered") {
      question.validationStatus = "accepted";
      question.validationNotes =
        "Answer accepted by mock validation. Original answer is kept in the record.";
    } else if (input.answerStatus === "skipped") {
      question.validationStatus = "undecided";
      question.validationNotes =
        "Skipped by the client. Remains unresolved in the brief and risk report.";
    } else {
      question.validationStatus = "undecided";
      question.validationNotes =
        "Client is undecided. Remains unresolved in the brief and risk report.";
    }

    let linkedRequirement: Requirement | null = null;

    if (question.requirementId) {
      linkedRequirement =
        project.requirements.find((item) => item.id === question.requirementId) ?? null;
      if (linkedRequirement && input.answerStatus === "answered") {
        const linkedRequirementId = linkedRequirement.id;
        linkedRequirement.status = "confirmed";
        linkedRequirement.sourceType = "client_answer";
        linkedRequirement.evidence = `Client answer: “${answer}”`;
        linkedRequirement.approvalStatus = "pending";
        linkedRequirement.updatedAt = now;
        question.validationNotes =
          "Answer accepted by mock validation. Linked requirement updated and marked for client review.";

        project.gaps = project.gaps.map((gap) => {
          if (
            gap.status === "open" &&
            gap.requirementIds.includes(linkedRequirementId)
          ) {
            return { ...gap, status: "resolved" };
          }
          return gap;
        });
      }
    }

    project.updatedAt = now;

    if (input.answerStatus === "answered") {
      const detail = linkedRequirement
        ? `${linkedRequirement.code} updated from the client answer and marked for review.`
        : "Client answer recorded and validated.";
      project.activity.unshift(
        makeActivity(project, "answer_submitted", "Answer validated", detail, now),
      );
    } else if (input.answerStatus === "skipped") {
      project.activity.unshift(
        makeActivity(
          project,
          "question_skipped",
          "Question skipped",
          `${truncate(question.question, 110)} — remains unresolved.`,
          now,
        ),
      );
    } else {
      project.activity.unshift(
        makeActivity(
          project,
          "question_undecided",
          "Question marked as undecided",
          `${truncate(question.question, 110)} — remains unresolved.`,
          now,
        ),
      );
    }

    project.status = deriveProjectStatus(project);
    writeProjects(sortProjects(projects));
    return cloneProject(project);
  },

  async generateBrief(projectId: string) {
    await wait(900);
    const projects = readProjects();
    const project = getProjectOrThrow(projects, projectId);
    if (project.requirements.length === 0) {
      throw new Error("Add at least one requirement before generating a brief.");
    }

    const now = nowIso();
    const brief = createNextBrief(project, makeId("brief"), now);
    project.briefs.unshift(brief);

    const activeCount = activeRequirements(project).length;
    project.activity.unshift(
      makeActivity(
        project,
        "brief_audited",
        `Brief v${brief.version} audit completed`,
        auditSummary(brief.audit, brief.auditStatus),
        now,
      ),
      makeActivity(
        project,
        "brief_generated",
        `Brief v${brief.version} generated`,
        `Built from ${activeCount} active requirements and ${project.questions.length} clarification questions.`,
        now,
      ),
    );

    project.updatedAt = now;
    project.status = deriveProjectStatus(project);
    writeProjects(sortProjects(projects));
    return cloneProject(project);
  },

  async updateProject(projectId: string, input: UpdateProjectInput) {
    await wait(120);
    const projects = readProjects();
    const project = getProjectOrThrow(projects, projectId);
    if (input.title !== undefined) project.title = input.title.trim();
    if (input.description !== undefined) project.description = input.description.trim();
    project.updatedAt = nowIso();
    writeProjects(sortProjects(projects));
    return cloneProject(project);
  },

  async deleteProject(projectId: string) {
    await wait(120);
    const projects = readProjects();
    if (!projects.some((item) => item.id === projectId)) {
      throw new Error("This project no longer exists in the local workspace.");
    }
    writeProjects(projects.filter((item) => item.id !== projectId));
  },

  async clearWorkspace() {
    await wait(220);
    writeProjects([]);
    return [];
  },

  async restoreDemoProjects() {
    await wait(320);
    const restored = cloneData(seedProjects);
    writeProjects(restored);
    return sortProjects(restored);
  },
};
