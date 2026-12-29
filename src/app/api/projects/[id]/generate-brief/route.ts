import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireCustomer, dbError, appendAudit, recordAiExecution } from "@/lib/server/api";
import { generateBriefSchema } from "@/lib/workflow/schemas";
import { createGeminiClient, AiError } from "@/lib/ai/ai-client";
import { runBriefPipeline } from "@/lib/workflow/orchestrator";
import type { BriefPipelineInput } from "@/lib/workflow/orchestrator";
import { AI_RATE_LIMITS, enforceRateLimit, getClientIp } from "@/lib/server/rate-limit";

export const maxDuration = 60;

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireCustomer();
  await enforceRateLimit(ctx.user.id, "brief", AI_RATE_LIMITS.brief, {
    ip: getClientIp(request),
  });
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  await parseJson(request, generateBriefSchema);

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) throw new Error("Project not found");

  if (project.requirements.length === 0) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "CONFLICT", message: "Add at least one requirement before generating a brief." } },
      { status: 409 },
    );
  }

  const client = createGeminiClient();
  const input: BriefPipelineInput = {
    project: {
      id: project.id,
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
      analysisContext: project.analysisContext ?? null,
    },
    requirements: project.requirements,
    questions: project.questions,
    gaps: project.gaps,
    previousBriefSummary: project.briefs[0]
      ? `Version ${project.briefs[0].version}: ${project.briefs[0].auditStatus}`
      : null,
  };

  const startedAt = Date.now();
  let result: Awaited<ReturnType<typeof runBriefPipeline>>;
  try {
    result = await runBriefPipeline(client, input);
  } catch (aiError) {
    const code = aiError instanceof AiError ? aiError.code : "error";
    await recordAiExecution(ctx.supabase, {
      projectId: id,
      stage: "brief_generation_audit",
      model: client.model,
      status: code === "timeout" || code === "invalid_output" ? code : "error",
      latencyMs: Date.now() - startedAt,
      error: aiError instanceof Error ? aiError.message : "Brief generation failed",
    });
    throw aiError;
  }
  await recordAiExecution(ctx.supabase, {
    projectId: id,
    stage: "brief_generation_audit",
    model: client.model,
    status: "success",
    latencyMs: Date.now() - startedAt,
  });

  // Version allocation and insert are serialised by the database function.
  const { data: createdBrief, error } = await ctx.supabase.rpc("create_brief_version", {
    p_project_id: id,
    p_content: result.content,
    p_audit_status: result.auditStatus,
    p_audit_report: result.audit,
  });
  if (error || !createdBrief) dbError("create_brief_version", error);
  const created = createdBrief as { briefId: string; version: number };
  const insertedBrief = { id: created.briefId };
  const nextVersion = created.version;

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "brief_generated",
    title: `Brief v${nextVersion} generated`,
    detail: `Audit: ${result.auditStatus}.`,
  });
  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "brief_audited",
    title: `Brief v${nextVersion} audit completed`,
    detail: result.aiSummary || `Audit status ${result.auditStatus}.`,
  });

  const updatedProject = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({
    success: true,
    data: { project: updatedProject, briefId: insertedBrief.id, version: nextVersion, auditStatus: result.auditStatus, audit: result.audit },
    error: null,
  });
});