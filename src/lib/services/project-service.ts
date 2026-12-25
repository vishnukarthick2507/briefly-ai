import type {
  AnswerInput,
  CreateProjectInput,
  Project,
  RequirementEdit,
  ReviewDecision,
  SubmitProjectInput,
} from "@/types";

/**
 * Frontend boundary for project data.
 *
 * The current implementation is a local mock. A Supabase-backed adapter can
 * replace it later and translate these calls to the documented Route Handlers
 * (`/api/projects`, `/api/projects/:id/...`) without changing UI components.
 */
export interface UpdateProjectInput {
  title?: string;
  description?: string;
}

export interface ProjectService {
  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project | null>;
  createProject(input: CreateProjectInput): Promise<Project>;
  updateProject(projectId: string, input: UpdateProjectInput): Promise<Project>;
  deleteProject(projectId: string): Promise<void>;
  analyzeProject(projectId: string): Promise<Project>;
  submitProject(projectId: string, input: SubmitProjectInput): Promise<Project>;
  updateRequirement(
    projectId: string,
    requirementId: string,
    edit: RequirementEdit,
  ): Promise<Project>;
  reviewRequirement(
    projectId: string,
    requirementId: string,
    decision: ReviewDecision,
  ): Promise<Project>;
  answerQuestion(
    projectId: string,
    questionId: string,
    input: AnswerInput,
  ): Promise<Project>;
  generateBrief(projectId: string): Promise<Project>;
  clearWorkspace(): Promise<Project[]>;
  restoreDemoProjects(): Promise<Project[]>;
}
