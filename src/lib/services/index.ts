import { isDemoMode } from "@/lib/config";
import { mockProjectService } from "@/lib/services/mock-project-service";
import { supabaseProjectService } from "@/lib/services/supabase-project-service";
import type { ProjectService } from "@/lib/services/project-service";

export const projectService: ProjectService = isDemoMode
  ? mockProjectService
  : supabaseProjectService;
