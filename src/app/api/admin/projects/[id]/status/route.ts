import { NextResponse } from "next/server";
import { route, parseJson, requireAdmin, requireUser, dbError, appendAudit, ApiError } from "@/lib/server/api";
import { developerStatusSchema } from "@/lib/workflow/schemas";
import { createInAppNotification } from "@/lib/server/in-app-notifications";

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  requireAdmin(ctx);

  const body = await parseJson(request, developerStatusSchema);

  const { data: updatedRow, error } = await ctx.supabase
    .from("projects")
    .update({ status: body.status })
    .eq("id", id)
    .select("id, title, user_id")
    .maybeSingle();
  if (error) dbError("projects.status", error);
  if (!updatedRow) throw new ApiError(404, "NOT_FOUND", "Project not found or not accessible.");

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "status_changed",
    title: "Status updated",
    detail: `Status set to ${body.status.replace(/_/g, " ")}.`,
  });

  await createInAppNotification({
    recipientId: updatedRow.user_id as string,
    projectId: id,
    type: body.status === "completed" ? "project_accepted" : "admin_message",
    eventType: body.status === "completed" ? "project_completed" : "status_changed",
    title:
      body.status === "completed"
        ? `Project completed: ${(updatedRow.title as string) ?? "Project"}`
        : `Status updated to ${body.status.replace(/_/g, " ")}`,
    detail: `Your project status is now ${body.status.replace(/_/g, " ")}.`,
    href: `/projects/${id}`,
  });

  return NextResponse.json({ success: true, data: { status: body.status }, error: null });
});
