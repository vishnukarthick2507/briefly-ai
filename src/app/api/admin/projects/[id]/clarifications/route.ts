import { NextResponse } from "next/server";
import { route, parseJson, requireUser, dbError } from "@/lib/server/api";
import { notifyClarificationRequested } from "@/lib/server/notifications";
import { developerClarificationSchema } from "@/lib/workflow/schemas";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }

  const body = await parseJson(request, developerClarificationSchema);

  const { data: inserted, error } = await ctx.supabase.rpc("request_project_clarification", {
    p_project_id: id,
    p_subject: body.subject,
    p_message: body.message,
  });
  if (error || !inserted) dbError("request_project_clarification", error);

  const { data: projectRow } = await ctx.supabase
    .from("projects")
    .select("title, user_id")
    .eq("id", id)
    .maybeSingle();
  if (projectRow) {
    await notifyClarificationRequested({
      projectId: id,
      projectTitle: projectRow.title as string,
      ownerId: projectRow.user_id as string,
      requestId: (inserted as { id: string }).id,
      subject: body.subject,
      message: body.message,
    });
  }

  return NextResponse.json({ success: true, data: inserted, error: null }, { status: 201 });
});
