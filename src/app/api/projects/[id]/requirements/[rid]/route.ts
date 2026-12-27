import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireCustomer, dbError, ApiError } from "@/lib/server/api";
import { requirementEditSchema } from "@/lib/workflow/schemas";

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string; rid: string }> }) => {
  const { id, rid } = await context.params;
  const ctx = await requireCustomer();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  const body = await parseJson(request, requirementEditSchema);
  const { data: updatedRow, error } = await ctx.supabase
    .from("requirements")
    .update({
      title: body.title,
      description: body.description,
      category: body.category,
      priority: body.priority,
    })
    .eq("id", rid)
    .eq("project_id", id)
    .select("id")
    .maybeSingle();
  if (error) dbError("requirements.update", error);
  if (!updatedRow) throw new ApiError(404, "NOT_FOUND", "Requirement not found.");

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({ success: true, data: project, error: null });
});