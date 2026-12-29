"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type {
  AnswerInput,
  CreateProjectInput,
  Project,
  RequirementEdit,
  ReviewDecision,
  SubmitProjectInput,
} from "@/types";
import { publishProject } from "@/lib/project-updates";
import { projectService } from "@/lib/services";

interface ProjectContextValue {
  projects: Project[];
  /** Set only inside /demo, where every page shows this project. */
  sampleProject?: Project;
  ready: boolean;
  loadError: string | null;
  reload: () => Promise<void>;
  createProject: (input: CreateProjectInput) => Promise<Project>;
  updateProject: (projectId: string, input: { title?: string; description?: string }) => Promise<Project>;
  deleteProject: (projectId: string) => Promise<void>;
  analyzeProject: (projectId: string) => Promise<Project>;
  submitProject: (projectId: string, input: SubmitProjectInput) => Promise<Project>;
  updateRequirement: (
    projectId: string,
    requirementId: string,
    edit: RequirementEdit,
  ) => Promise<Project>;
  reviewRequirement: (
    projectId: string,
    requirementId: string,
    decision: ReviewDecision,
  ) => Promise<Project>;
  answerQuestion: (
    projectId: string,
    questionId: string,
    input: AnswerInput,
  ) => Promise<Project>;
  generateBrief: (projectId: string) => Promise<Project>;
  clearWorkspace: () => Promise<Project[]>;
  restoreDemoProjects: () => Promise<Project[]>;
}

export const ProjectContext = createContext<ProjectContextValue | null>(null);

function sortByUpdated(projects: Project[]): Project[] {
  return [...projects].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function loadProjects() {
    try {
      setLoadError(null);
      const data = await projectService.listProjects();
      setProjects(data);
    } catch (error) {
      setLoadError(errorMessage(error, "Your projects could not be loaded."));
    } finally {
      setReady(true);
    }
  }

  useEffect(() => {
    let active = true;
    projectService
      .listProjects()
      .then((data) => {
        if (!active) return;
        setProjects(data);
        setReady(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(errorMessage(error, "Your projects could not be loaded."));
        setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  function replaceProject(updated: Project) {
    publishProject(updated);
    setProjects((current) =>
      sortByUpdated([updated, ...current.filter((item) => item.id !== updated.id)]),
    );
  }

  async function createProject(input: CreateProjectInput): Promise<Project> {
    const project = await projectService.createProject(input);
    setProjects((current) => sortByUpdated([project, ...current]));
    return project;
  }

  async function updateProject(
    projectId: string,
    input: { title?: string; description?: string },
  ): Promise<Project> {
    const updated = await projectService.updateProject(projectId, input);
    replaceProject(updated);
    return updated;
  }

  async function deleteProject(projectId: string): Promise<void> {
    await projectService.deleteProject(projectId);
    setProjects((current) => current.filter((item) => item.id !== projectId));
  }

  async function analyzeProject(projectId: string): Promise<Project> {
    const updated = await projectService.analyzeProject(projectId);
    replaceProject(updated);
    return updated;
  }

  async function submitProject(
    projectId: string,
    input: SubmitProjectInput,
  ): Promise<Project> {
    const updated = await projectService.submitProject(projectId, input);
    replaceProject(updated);
    return updated;
  }

  async function updateRequirement(
    projectId: string,
    requirementId: string,
    edit: RequirementEdit,
  ): Promise<Project> {
    const updated = await projectService.updateRequirement(
      projectId,
      requirementId,
      edit,
    );
    replaceProject(updated);
    return updated;
  }

  async function reviewRequirement(
    projectId: string,
    requirementId: string,
    decision: ReviewDecision,
  ): Promise<Project> {
    const updated = await projectService.reviewRequirement(
      projectId,
      requirementId,
      decision,
    );
    replaceProject(updated);
    return updated;
  }

  async function answerQuestion(
    projectId: string,
    questionId: string,
    input: AnswerInput,
  ): Promise<Project> {
    const updated = await projectService.answerQuestion(projectId, questionId, input);
    replaceProject(updated);
    return updated;
  }

  async function generateBrief(projectId: string): Promise<Project> {
    const updated = await projectService.generateBrief(projectId);
    replaceProject(updated);
    return updated;
  }

  async function clearWorkspace(): Promise<Project[]> {
    const data = await projectService.clearWorkspace();
    setProjects(data);
    return data;
  }

  async function restoreDemoProjects(): Promise<Project[]> {
    const data = await projectService.restoreDemoProjects();
    setProjects(data);
    return data;
  }

  return (
    <ProjectContext.Provider
      value={{
        projects,
        ready,
        loadError,
        reload: loadProjects,
        createProject,
        updateProject,
        deleteProject,
        analyzeProject,
        submitProject,
        updateRequirement,
        reviewRequirement,
        answerQuestion,
        generateBrief,
        clearWorkspace,
        restoreDemoProjects,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProjects(): ProjectContextValue {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error("useProjects must be used inside ProjectProvider.");
  }
  return context;
}
