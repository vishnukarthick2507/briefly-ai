import { assertCanEdit, requireProjectAccess, loadProject, loadProfileNames } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireUser, dbError } from "@/lib/server/api";
import { updateProjectSchema } from "@/lib/workflow/schemas";

export const GET = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  const names = await loadProfileNames(ctx.supabase, [
    access.row.user_id,
    access.row.assigned_developer_id,
  ]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) {
    return NextResponse.json({ success: false, data: null, error: { code: "NOT_FOUND", message: "Project not found." } }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: project, error: null });
});

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  // Only editors/owners can edit.
  const { assertCanEdit } = await import("@/lib/server/project-repo");
  assertCanEdit(access);

  const body = await parseJson(request, updateProjectSchema);
  const update: Record<string, unknown> = {};
  if (body.title !== undefined) update.title = body.title;
  if (body.description !== undefined) update.description = body.description;
  if (body.businessDomain !== undefined) update.business_domain = body.businessDomain;
  if (body.targetAudience !== undefined) update.target_audience = body.targetAudience;
  if (body.expectedOutcome !== undefined) update.expected_outcome = body.expectedOutcome;
  if (body.budget !== undefined) update.budget = body.budget;
  if (body.timeline !== undefined) update.timeline = body.timeline;
  if (body.constraints !== undefined) update.constraints = body.constraints;

  if (Object.keys(update).length > 0) {
    const { error } = await ctx.supabase.from("projects").update(update).eq("id", id);
    if (error) dbError("projects.update", error);
  }

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({ success: true, data: project, error: null });
});

export const DELETE = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);
  if (access.projectRole !== "owner") {
    return NextResponse.json(
      { success: false, data: null, error: { code: "FORBIDDEN", message: "Only the project owner can delete this project." } },
      { status: 403 },
    );
  }
  // RLS only allows deleting projects in editable states for their owner.
  const { data: deleted, error } = await ctx.supabase
    .from("projects")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) dbError("projects.delete", error);
  if (!deleted || deleted.length === 0) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "CONFLICT", message: "This project can no longer be deleted in its current state." } },
      { status: 409 },
    );
  }
  return NextResponse.json({ success: true, data: { id, deleted: true }, error: null });
});