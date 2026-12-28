import { NextResponse } from "next/server";
import { route, parseJson, requireUser, requireAdmin, dbError, appendAudit, ApiError } from "@/lib/server/api";
import { assignmentSchema } from "@/lib/workflow/schemas";
import { notifyDeveloperAssigned } from "@/lib/server/notifications";

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  await requireAdmin(ctx);

  const body = await parseJson(request, assignmentSchema);

  if (body.developerId) {
    const { data: targetProfile, error: profileError } = await ctx.supabase
      .from("profiles")
      .select("id, role")
      .eq("id", body.developerId)
      .maybeSingle();
    if (profileError) dbError("profiles.lookup_assignee", profileError);
    if (!targetProfile || targetProfile.role !== "developer") {
      throw new ApiError(400, "VALIDATION_ERROR", "Choose a user with the developer role.");
    }
  }

  const { data: currentProject, error: currentProjectError } = await ctx.supabase
    .from("projects").select("assigned_developer_id").eq("id", id).maybeSingle();
  if (currentProjectError) dbError("projects.assignment_lookup", currentProjectError);
  if (!currentProject) throw new ApiError(404, "NOT_FOUND", "Project not found.");
  if ((currentProject.assigned_developer_id ?? null) === (body.developerId ?? null)) {
    return NextResponse.json({ success: true, data: { developerId: body.developerId, unchanged: true }, error: null });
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
    detail: body.developerId ? `Assigned to ${body.developerId}` : "Assignment cleared.",
  });

  // Insert assignment message into shared conversation with duplicate protection
  const { data: existingMessages, error: msgSelectError } = await ctx.supabase
    .from("project_messages")
    .select("id")
    .eq("project_id", id)
    .eq("role", "admin")
    .ilike("content", `%Developer assigned to ${body.developerId || ""}%`);
  
  const messageContent = body.developerId
    ? `Developer assigned to project: ${body.developerId}`
    : "Assignment cleared.";
  
  // Only insert if no similar message exists (duplicate protection)
  const hasExisting = msgSelectError ? true : (!existingMessages || existingMessages.length === 0);
  
  if (hasExisting) {
    const { error: msgError } = await ctx.supabase.from("project_messages").insert({
      project_id: id,
      sender_id: ctx.profile.id,
      role: "admin" as const,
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
  }

  return NextResponse.json({ success: true, data: { developerId: body.developerId }, error: null });
});
