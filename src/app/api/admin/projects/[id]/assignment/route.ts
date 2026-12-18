import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { assignmentSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }

  const body = await parseJson(request, assignmentSchema);

  const { error } = await ctx.supabase
    .from("projects")
    .update({
      assigned_developer_id: body.developerId,
      assigned_at: body.developerId ? new Date().toISOString() : null,
    })
    .eq("id", id);
  if (error) throw new Error(error.message);

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "developer_assigned",
    title: "Developer assigned",
    detail: body.developerId ? `Assigned to ${body.developerId}` : "Assignment cleared.",
  });

  return NextResponse.json({ success: true, data: { developerId: body.developerId }, error: null });
});
