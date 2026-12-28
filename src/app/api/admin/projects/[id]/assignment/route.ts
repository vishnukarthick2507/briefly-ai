import { NextResponse } from "next/server";
import {
  route,
  parseJson,
  requireUser,
  requireAdmin,
  dbError,
  appendAudit,
  ApiError,
  uuidParam,
} from "@/lib/server/api";
import { assignmentSchema } from "@/lib/workflow/schemas";
import { notifyDeveloperAssigned } from "@/lib/server/notifications";
import { createInAppNotification } from "@/lib/server/in-app-notifications";

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  uuidParam(id, "project ID");

  const ctx = await requireUser();
  requireAdmin(ctx);

  const body = await parseJson(request, assignmentSchema);

  let developerName: string | null = null;
  if (body.developerId) {
    const { data: targetProfile, error: profileError } = await ctx.supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .eq("id", body.developerId)
      .maybeSingle();
    if (profileError) dbError("profiles.lookup_assignee", profileError);
    if (!targetProfile || targetProfile.role !== "developer") {
      throw new ApiError(400, "VALIDATION_ERROR", "Choose a user with the developer role.");
    }
    developerName = targetProfile.full_name || targetProfile.email || "Developer team";
  }

  const { data: currentProject, error: currentProjectError } = await ctx.supabase
    .from("projects")
    .select("assigned_developer_id, user_id")
    .eq("id", id)
    .maybeSingle();
  if (currentProjectError) dbError("projects.assignment_lookup", currentProjectError);
  if (!currentProject) throw new ApiError(404, "NOT_FOUND", "Project not found.");
  if ((currentProject.assigned_developer_id ?? null) === (body.developerId ?? null)) {
    return NextResponse.json({
      success: true,
      data: { developerId: body.developerId, developerName, unchanged: true },
      error: null,
    });
  }

  const assignedAt = body.developerId ? new Date().toISOString() : null;
  const { data: updatedRow, error } = await ctx.supabase
    .from("projects")
    .update({
      assigned_developer_id: body.developerId,
      assigned_at: assignedAt,
    })
    .eq("id", id)
    .select("id, title")
    .maybeSingle();
  if (error) dbError("projects.assign", error);
  if (!updatedRow) throw new ApiError(404, "NOT_FOUND", "Project not found.");

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "developer_assigned",
    title: "Developer assigned",
    detail: developerName ? `Assigned to ${developerName}.` : "Assignment cleared.",
  });

  const messageContent = developerName
    ? `This project has been assigned to ${developerName}. You can communicate directly with your assigned team in this shared project conversation.`
    : "Developer assignment has been cleared.";

  const { data: existingMessages, error: msgSelectError } = await ctx.supabase
    .from("project_messages")
    .select("id")
    .eq("project_id", id)
    .eq("role", "admin")
    .eq("content", messageContent)
    .order("created_at", { ascending: false })
    .limit(1);

  const shouldInsertMessage = !msgSelectError && (!existingMessages || existingMessages.length === 0);
  if (shouldInsertMessage) {
    const { error: msgError } = await ctx.supabase.from("project_messages").insert({
      project_id: id,
      sender_id: ctx.user.id,
      role: "admin",
      content: messageContent,
    });
    if (msgError) console.error("Failed to insert assignment message:", msgError);
  }

  if (body.developerId && assignedAt) {
    await notifyDeveloperAssigned({
      projectId: id,
      projectTitle: (updatedRow.title as string) ?? "Project",
      developerId: body.developerId,
      assignedAt,
    });
    await createInAppNotification({
      recipientId: currentProject.user_id as string,
      projectId: id,
      type: "developer_assigned",
      eventType: "developer_assigned",
      title: `Assigned to ${developerName}`,
      detail: `Your project "${(updatedRow.title as string) ?? "Project"}" is now assigned to ${developerName}.`,
      href: `/projects/${id}/conversation`,
      dedupeKey: `assignment:${id}:${body.developerId}:${assignedAt}`,
    });
    await createInAppNotification({
      recipientId: body.developerId,
      projectId: id,
      type: "developer_assigned",
      eventType: "developer_assigned",
      title: `Project assigned: ${(updatedRow.title as string) ?? "Project"}`,
      detail: `Your team (${developerName}) has been assigned to this project.`,
      href: `/developer/projects/${id}`,
      dedupeKey: `assignment:${id}:dev:${body.developerId}:${assignedAt}`,
    });
  }

  return NextResponse.json({
    success: true,
    data: { developerId: body.developerId, developerName, assignedAt },
    error: null,
  });
});
