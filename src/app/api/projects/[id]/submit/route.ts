import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { submitProjectSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  const body = await parseJson(request, submitProjectSchema);

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) throw new Error("Project not found");

  const latestBrief = project.briefs[0];
  if (!latestBrief) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "CONFLICT", message: "Generate a brief before submitting." } },
      { status: 409 },
    );
  }

  const { data: submission, error } = await ctx.supabase
    .from("project_submissions")
    .insert({
      project_id: id,
      submitted_by: ctx.user.id,
      submitted_by_name: ctx.profile.full_name,
      brief_id: latestBrief.id,
      brief_version: latestBrief.version,
      checklist: body,
      approval_snapshot: {},
    })
    .select("*")
    .single();
  if (error || !submission) throw new Error(error?.message ?? "Submission failed");

  await ctx.supabase
    .from("projects")
    .update({
      status: "submitted_for_review",
      submitted_at: new Date().toISOString(),
      submitted_brief_id: latestBrief.id,
      submitted_brief_version: latestBrief.version,
    })
    .eq("id", id);

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "brief_submitted",
    title: "Project submitted for review",
    detail: `Brief v${latestBrief.version} submitted to the developer queue.`,
    metadata: { submissionId: submission.id },
  });

  const updatedProject = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({ success: true, data: { project: updatedProject, submission }, error: null });
});