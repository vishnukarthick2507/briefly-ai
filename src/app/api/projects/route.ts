import { loadProject, loadProfileNames } from "@/lib/server/project-repo";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { route, parseJson, requireCustomer, requireUser, dbError, appendAudit } from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createProjectSchema } from "@/lib/workflow/schemas";
import { isAiConfigured } from "@/lib/ai/ai-client";
import { runAnalysisForProject } from "@/lib/server/analysis-runner";
import type { AnalysisPipelineInput } from "@/lib/workflow/orchestrator";
import { PROJECT_RATE_LIMITS, enforceRateLimit, getClientIp } from "@/lib/server/rate-limit";

export const maxDuration = 120;

export const GET = route(async () => {
  const existing = await requireUser().catch(() => null);
  const ctx = existing?.profile.role === "developer" ? existing : await requireCustomer();

  // Developer workspaces contain only projects explicitly assigned to that
  // developer. Use the server-only admin client so the assigned-developer
  // relationship remains the authorization boundary even when RLS policies
  // are configured for client-owned projects only.
  const supabase = ctx.profile.role === "developer" ? createSupabaseAdminClient() : ctx.supabase;
  let query = supabase.from("projects").select("id").order("updated_at", { ascending: false });
  if (ctx.profile.role === "developer") query = query.eq("assigned_developer_id", ctx.user.id);
  else query = query.eq("user_id", ctx.user.id);

  const { data, error } = await query;
  if (error) dbError("projects.list", error);
  const ids = (data ?? []).map((row: { id: string }) => row.id);
  const names = await loadProfileNames(supabase, [ctx.profile.id]);
  const { loadProjectsByIds } = await import("@/lib/server/project-repo");
  const projects = await loadProjectsByIds(supabase, ids, names);
  return NextResponse.json({ success: true, data: projects, error: null });
});

export const POST = route(async (request: Request) => {
  const ctx = await requireCustomer();
  await enforceRateLimit(ctx.user.id, "project-creation", PROJECT_RATE_LIMITS.projectCreation, {
    ip: getClientIp(request),
  });
  const body = await parseJson(request, createProjectSchema);
  const supabase = ctx.supabase;

  // Do not use RETURNING here. The SELECT policy needs the owner membership,
  // and that membership is created by an AFTER INSERT trigger. Generate the id
  // locally, insert, then load the project after the trigger has committed.
  const insertedId = randomUUID();
  const { error } = await supabase.from("projects").insert({
    id: insertedId,
    user_id: ctx.user.id,
    title: body.title,
    description: body.description,
    industry: body.industry,
    initial_idea: body.initialIdea,
    business_domain: body.businessDomain ?? null,
    target_audience: body.targetAudience ?? null,
    expected_outcome: body.expectedOutcome ?? null,
    budget: body.budget ?? null,
    timeline: body.timeline ?? null,
    constraints: body.constraints ?? null,
    status: "draft",
  });
  if (error) dbError("projects.insert", error);

  if (isAiConfigured()) {
    const input: AnalysisPipelineInput = {
      title: body.title,
      description: body.description,
      industry: body.industry,
      initialIdea: body.initialIdea,
      businessDomain: body.businessDomain ?? null,
      targetAudience: body.targetAudience ?? null,
      expectedOutcome: body.expectedOutcome ?? null,
      budget: body.budget ?? null,
      timeline: body.timeline ?? null,
      constraints: body.constraints ?? null,
    };

    try {
      await runAnalysisForProject({ supabase, projectId: insertedId, input });
    } catch {
      // The runner already rolled the project back to draft and wrote audit
      // and AI execution records. Return the draft so the client can retry.
      const failedProject = await loadProject(supabase, insertedId, new Map());
      return NextResponse.json(
        { success: true, data: failedProject, error: null },
        { status: 201 },
      );
    }
  } else {
    await appendAudit(supabase, {
      projectId: insertedId,
      eventType: "project_created",
      title: "Project created",
      detail: "AI not configured; analysis skipped.",
    });
  }

  const project = await loadProject(supabase, insertedId, new Map());
  return NextResponse.json({ success: true, data: project, error: null }, { status: 201 });
});
