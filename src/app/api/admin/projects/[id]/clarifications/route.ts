import { NextResponse } from "next/server";
import {
  route,
  parseJson,
  requireAdmin,
  requireUser,
  dbError,
  appendAudit,
  ApiError,
  uuidParam,
} from "@/lib/server/api";
import { notifyClarificationRequested } from "@/lib/server/notifications";
import { createInAppNotification } from "@/lib/server/in-app-notifications";
import { developerClarificationSchema } from "@/lib/workflow/schemas";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  uuidParam(id, "project ID");

  const ctx = await requireUser();
  requireAdmin(ctx);

  const body = await parseJson(request, developerClarificationSchema);

  const { data: projectRow, error: projErr } = await ctx.supabase
    .from("projects")
    .select("id, title, user_id, status")
    .eq("id", id)
    .maybeSingle();
  if (projErr) dbError("projects.lookup", projErr);
  if (!projectRow) throw new ApiError(404, "NOT_FOUND", "Project not found.");

  // Try RPC first; if service-role auth.uid() is null, insert directly so
  // admin-initiated clarifications always persist reliably.
  let inserted: { id: string; subject: string; message: string; status: string } | null = null;
  const { data: rpcResult, error: rpcError } = await ctx.supabase.rpc(
    "request_project_clarification",
    {
      p_project_id: id,
      p_subject: body.subject,
      p_message: body.message,
    },
  );
  if (!rpcError && rpcResult) {
    inserted = rpcResult as { id: string; subject: string; message: string; status: string };
  } else {
    const { data: directRow, error: insertError } = await ctx.supabase
      .from("developer_clarification_requests")
      .insert({
        project_id: id,
        requested_by: ctx.user.id,
        subject: body.subject.trim(),
        message: body.message.trim(),
        status: "open",
      })
      .select("id, subject, message, status")
      .single();
    if (insertError) dbError("developer_clarification_requests.insert", insertError);
    inserted = directRow as { id: string; subject: string; message: string; status: string };

    if (projectRow.status === "submitted_for_review") {
      await ctx.supabase
        .from("projects")
        .update({ status: "developer_clarification_required" })
        .eq("id", id);
    }

    await appendAudit(ctx.supabase, {
      projectId: id,
      eventType: "clarification_requested",
      title: "Clarification requested",
      detail: body.subject.trim(),
    });
  }

  await notifyClarificationRequested({
    projectId: id,
    projectTitle: projectRow.title as string,
    ownerId: projectRow.user_id as string,
    requestId: inserted.id,
    subject: body.subject,
    message: body.message,
  });

  await createInAppNotification({
    recipientId: projectRow.user_id as string,
    projectId: id,
    type: "admin_message",
    eventType: "clarification_requested",
    title: `Clarification requested: ${body.subject.trim()}`,
    detail: body.message.trim(),
    href: `/projects/${id}`,
    dedupeKey: `clarification:${inserted.id}:requested`,
  });

  return NextResponse.json({ success: true, data: inserted, error: null }, { status: 201 });
});
