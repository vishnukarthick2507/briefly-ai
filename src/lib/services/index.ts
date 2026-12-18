import { mockProjectService } from "@/lib/services/mock-project-service";
import type { ProjectService } from "@/lib/services/project-service";

/**
 * Swap this adapter for a Supabase-backed implementation when the backend
 * routes are ready. Components only use the ProjectService interface.
 */
export const projectService: ProjectService = mockProjectService;
