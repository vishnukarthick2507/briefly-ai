import { NextResponse } from "next/server";
import { route, parseJson, requireUser, dbError, appendAudit, ApiError } from "@/lib/server/api";
import { developerStatusSchema } from "@/lib/workflow/schemas";

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }

  const body = await parseJson(request, developerStatusSchema);

  const { data: updatedRow, error } = await ctx.supabase
    .from("projects")
    .update({ status: body.status })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) dbError("projects.status", error);
  if (!updatedRow) throw new ApiError(404, "NOT_FOUND", "Project not found or not accessible.");

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "status_changed",
    title: "Status updated",
    detail: `Status set to ${body.status}.`,
  });

  return NextResponse.json({ success: true, data: { status: body.status }, error: null });
});
