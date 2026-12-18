import { loadProject, loadProfileNames } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { createProjectSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";
import { createGeminiClient } from "@/lib/ai/ai-client";
import { runAnalysisPipeline } from "@/lib/workflow/orchestrator";
import type { AnalysisPipelineInput } from "@/lib/workflow/orchestrator";
import { isAiConfigured } from "@/lib/ai/ai-client";

export const GET = route(async () => {
  const ctx = await requireUser();
  const { data, error } = await ctx.supabase
    .from("projects")
    .select("id")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((row: { id: string }) => row.id);
  const names = await loadProfileNames(ctx.supabase, [ctx.profile.id]);
  const projects = await (async () => {
    const { loadProjectsByIds } = await import("@/lib/server/project-repo");
    return loadProjectsByIds(ctx.supabase, ids, names);
  })();
  return NextResponse.json({ success: true, data: projects, error: null });
});

export const POST = route(async (request: Request) => {
  const ctx = await requireUser();
  const body = await parseJson(request, createProjectSchema);
  const supabase = ctx.supabase;

  const { data: inserted, error } = await supabase
    .from("projects")
    .insert({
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
    })
    .select("*")
    .single();

  if (error || !inserted) throw new Error(error?.message ?? "Insert failed");

  // Analyze immediately using Gemini when configured.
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

    // Move to analyzing.
    await supabase
      .from("projects")
      .update({ status: "analyzing" })
      .eq("id", inserted.id);

    const client = createGeminiClient();
    const pipeline = await runAnalysisPipeline(client, input);

    // Persist requirements.
    const tempToId = new Map<string, string>();
    const reqRows: Array<Record<string, unknown>> = [];
    pipeline.requirements.forEach((req, index) => {
      reqRows.push({
        project_id: inserted.id,
        code: req.requirementCode ?? `REQ-${String(index + 1).padStart(3, "0")}`,
        title: req.title,
        description: req.description,
        category: req.category,
        status: req.status,
        evidence: req.evidence,
        source_type: req.sourceType,
        approval_status: "pending",
        priority: req.priority,
        confidence: req.confidence ?? null,
      });
    });

    const { data: insertedReqs } = await supabase
      .from("requirements")
      .insert(reqRows)
      .select("id, code");

    (insertedReqs ?? []).forEach((row: { id: string; code: string }, idx: number) => {
      const draft = pipeline.requirements[idx];
      if (draft) tempToId.set(draft.tempId, row.id);
    });

    // Persist gaps.
    if (pipeline.gaps.length > 0) {
      await supabase.from("project_gaps").insert(
        pipeline.gaps.map((gap) => ({
          project_id: inserted.id,
          kind: gap.kind,
          title: gap.title,
          description: gap.description,
          severity: gap.severity,
          impact: gap.impact,
          resolution: gap.resolution,
          requirement_ids: gap.relatedTempIds
            .map((tid) => tempToId.get(tid))
            .filter(Boolean) as string[],
          status: "open",
        })),
      );
    }

    // Persist questions.
    if (pipeline.questions.length > 0) {
      await supabase.from("questions").insert(
        pipeline.questions.map((q) => ({
          project_id: inserted.id,
          requirement_id:
            q.relatedTempIds.length > 0
              ? (tempToId.get(q.relatedTempIds[0]) ?? null)
              : null,
          question: q.question,
          reason: q.reason,
          priority: q.priority,
          answer_type: q.answerType,
          options: q.options,
          status: "open",
        })),
      );
    }

    // Update analysis context + status.
    await supabase
      .from("projects")
      .update({
        analysis_context: pipeline.analysisContext,
        status: pipeline.questions.some(() => true)
          ? "clarification_required"
          : "awaiting_client_review",
      })
      .eq("id", inserted.id);

    await appendAudit(supabase, {
      projectId: inserted.id,
      eventType: "analysis_completed",
      title: "Analysis completed",
      detail: `${pipeline.requirements.length} requirements extracted. ${pipeline.questions.length} clarification questions generated.`,
    });
  } else {
    // Demo fallback: keep draft; frontend mock would have analyzed. In production without AI, leave draft.
    await appendAudit(supabase, {
      projectId: inserted.id,
      eventType: "project_created",
      title: "Project created",
      detail: "AI not configured; analysis skipped.",
    });
  }

  const project = await loadProject(supabase, inserted.id, new Map());
  return NextResponse.json({ success: true, data: project, error: null }, { status: 201 });
});