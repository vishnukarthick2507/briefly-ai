import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiError,
  appendAudit,
  dbError,
  parseJson,
  requireTeam,
  route,
  uuidParam,
} from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createInAppNotification } from "@/lib/server/in-app-notifications";

const statusSchema = z.object({
  status: z.enum(["in_development", "completed"]),
});

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  uuidParam(id, "project ID");

  const ctx = await requireTeam();
  if (ctx.isAnonymous || (ctx.profile.role !== "developer" && ctx.profile.role !== "admin")) {
    throw new ApiError(401, "UNAUTHENTICATED", "Sign in with a developer account to update status.");
  }

  const body = await parseJson(request, statusSchema);
  const admin = createSupabaseAdminClient();

  const { data: project, error: lookupError } = await admin
    .from("projects")
    .select("id, title, user_id, assigned_developer_id, status")
    .eq("id", id)
    .maybeSingle();
  if (lookupError) dbError("developer.status.lookup", lookupError);
  if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found.");

  if (ctx.profile.role === "developer" && project.assigned_developer_id !== ctx.user.id) {
    throw new ApiError(403, "FORBIDDEN", "This project is not assigned to your developer team.");
  }

  const { error: updateError } = await admin
    .from("projects")
    .update({ status: body.status })
    .eq("id", id);
  if (updateError) dbError("developer.status.update", updateError);

  await appendAudit(admin, {
    projectId: id,
    eventType: "status_changed",
    title: "Status updated by developer",
    detail: `${ctx.profile.full_name || "Developer"} set status to ${body.status}.`,
  });

  await createInAppNotification({
    recipientId: project.user_id as string,
    projectId: id,
    type: body.status === "completed" ? "project_accepted" : "developer_message",
    eventType: body.status === "completed" ? "project_completed" : "status_changed",
    title:
      body.status === "completed"
        ? `Project completed by ${ctx.profile.full_name || "Developer"}`
        : `${ctx.profile.full_name || "Developer"} updated status to ${body.status.replace(/_/g, " ")}`,
    detail: `Your project "${(project.title as string) ?? "Project"}" is now ${body.status.replace(/_/g, " ")}.`,
    href: `/projects/${id}`,
  });

  return NextResponse.json({ success: true, data: { status: body.status }, error: null });
});
