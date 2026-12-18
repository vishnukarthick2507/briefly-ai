import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { generateBriefSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";
import { createGeminiClient } from "@/lib/ai/ai-client";
import { runBriefPipeline } from "@/lib/workflow/orchestrator";
import type { BriefPipelineInput } from "@/lib/workflow/orchestrator";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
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

  const result = await runBriefPipeline(client, input);

  // Determine next version.
  const { data: maxRow } = await ctx.supabase
    .from("briefs")
    .select("version")
    .eq("project_id", id)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextVersion = ((maxRow?.version as number | undefined) ?? 0) + 1;

  const { data: insertedBrief, error } = await ctx.supabase
    .from("briefs")
    .insert({
      project_id: id,
      version: nextVersion,
      content: result.content,
      audit_status: result.auditStatus,
      audit_report: result.audit,
      created_by: ctx.user.id,
    })
    .select("*")
    .single();
  if (error || !insertedBrief) throw new Error(error?.message ?? "Brief insert failed");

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