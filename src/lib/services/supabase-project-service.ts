import type { Project } from "@/types";
import type { ProjectService, UpdateProjectInput } from "@/lib/services/project-service";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = await res.json();
  if (!json?.success) {
    throw new Error(json?.error?.message ?? "Request failed");
  }
  return json.data as T;
}

export const supabaseProjectService: ProjectService = {
  async listProjects() {
    return request<Project[]>("/api/projects");
  },
  async getProject(id) {
    const data = await request<Project>(`/api/projects/${id}`);
    return data ?? null;
  },
  async createProject(input) {
    return request<Project>("/api/projects", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  async updateProject(projectId: string, input: UpdateProjectInput) {
    return request<Project>(`/api/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },
  async deleteProject(projectId: string) {
    await request<{ id: string; deleted: boolean }>(`/api/projects/${projectId}`, {
      method: "DELETE",
    });
  },
  async analyzeProject(projectId) {
    return request<Project>(`/api/projects/${projectId}/analyze`, {
      method: "POST",
    });
  },
  async submitProject(projectId, input) {
    const data = await request<{ project: Project }>(`/api/projects/${projectId}/submit`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    return data.project;
  },
  async updateRequirement(projectId, requirementId, edit) {
    const data = await request<Project>(`/api/projects/${projectId}/requirements/${requirementId}`, {
      method: "PATCH",
      body: JSON.stringify(edit),
    });
    return data;
  },
  async reviewRequirement(projectId, requirementId, decision) {
    const data = await request<Project>(`/api/projects/${projectId}/requirements/${requirementId}/review`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
    return data;
  },
  async answerQuestion(projectId, questionId, input) {
    const data = await request<{ project: Project }>(`/api/projects/${projectId}/answer`, {
      method: "POST",
      body: JSON.stringify({ questionId, ...input }),
    });
    return data.project;
  },
  async generateBrief(projectId) {
    const data = await request<{ project: Project }>(`/api/projects/${projectId}/generate-brief`, {
      method: "POST",
      body: JSON.stringify({ includeUnresolvedItems: true }),
    });
    return data.project;
  },
  async clearWorkspace() {
    return [];
  },
  async restoreDemoProjects() {
    return this.listProjects();
  },
};
