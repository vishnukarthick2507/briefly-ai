import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireCustomer, ApiError } from "@/lib/server/api";
import { isAiConfigured } from "@/lib/ai/ai-client";
import { runAnalysisForProject } from "@/lib/server/analysis-runner";
import { AI_RATE_LIMITS, enforceRateLimit, getClientIp } from "@/lib/server/rate-limit";
import type { AnalysisPipelineInput } from "@/lib/workflow/orchestrator";

export const maxDuration = 120;

/**
 * Retry analysis for a project that stayed in draft after an AI failure.
 * The database function refuses duplicate rows, so a double retry is safe.
 */
export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireCustomer();
  await enforceRateLimit(ctx.user.id, "project-analysis", AI_RATE_LIMITS.projectAnalysis, {
    ip: getClientIp(request),
  });

  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  if (!isAiConfigured()) {
    throw new ApiError(
      503,
      "CONFIGURATION_ERROR",
      "The AI provider is not configured on this server.",
    );
  }

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found.");

  if (project.status !== "draft") {
    throw new ApiError(
      409,
      "CONFLICT",
      "Only draft projects can be analyzed. This project already has analysis results.",
    );
  }
  if (project.requirements.length > 0 || project.questions.length > 0 || project.gaps.length > 0) {
    throw new ApiError(
      409,
      "CONFLICT",
      "This draft already contains analysis data. Reload the project.",
    );
  }

  const input: AnalysisPipelineInput = {
    title: project.title,
    description: project.description,
    industry: project.industry,
    initialIdea: project.initialIdea,
    businessDomain: project.businessDomain ?? null,
    targetAudience: project.targetAudience ?? null,
    expectedOutcome: project.expectedOutcome ?? null,
    budget: project.budget ?? null,
    timeline: project.timeline ?? null,
    constraints: project.constraints ?? null,
  };

  await runAnalysisForProject({ supabase: ctx.supabase, projectId: id, input });
  const updatedProject = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({ success: true, data: updatedProject, error: null });
});
