import { requireProjectAccess, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireCustomer, dbError } from "@/lib/server/api";
import { respondClarificationSchema } from "@/lib/workflow/schemas";
import { createInAppNotification } from "@/lib/server/in-app-notifications";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string; cid: string }> }) => {
  const { id, cid } = await context.params;
  const ctx = await requireCustomer();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  const body = await parseJson(request, respondClarificationSchema);

  const { data: result, error } = await ctx.supabase.rpc("respond_project_clarification", {
    p_project_id: id,
    p_request_id: cid,
    p_message: body.message,
  });
  if (error) dbError("respond_project_clarification", error);

  if (access.row.assigned_developer_id) {
    await createInAppNotification({
      recipientId: access.row.assigned_developer_id,
      projectId: id,
      type: "client_message",
      eventType: "clarification_responded",
      title: "Client responded to clarification request",
      detail: body.message.trim().slice(0, 240),
      href: `/developer/projects/${id}`,
      dedupeKey: `clarification:${cid}:responded:${Date.now()}`,
    });
  }

  return NextResponse.json({ success: true, data: result, error: null }, { status: 201 });
});