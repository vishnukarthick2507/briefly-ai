import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireCustomer, dbError, ApiError } from "@/lib/server/api";
import { submitProjectSchema } from "@/lib/workflow/schemas";
import { notifyProjectSubmitted } from "@/lib/server/notifications";
import { createInAppNotification } from "@/lib/server/in-app-notifications";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireCustomer();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  const body = await parseJson(request, submitProjectSchema);

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);

  const { data: submitted, error } = await ctx.supabase.rpc("submit_project_for_review", {
    p_project_id: id,
    p_checklist: body,
  });
  if (error) dbError("submit_project_for_review", error);

  const updatedProject = await loadProject(ctx.supabase, id, names);
  if (!updatedProject) throw new ApiError(404, "NOT_FOUND", "Project not found.");
  const submittedObj =
    submitted && typeof submitted === "object"
      ? (submitted as { submissionId?: string; submissionVersion?: number })
      : {};
  const submissionId = submittedObj.submissionId;
  const submission = updatedProject.submission ?? (submissionId ? { id: submissionId } : null);

  if (submissionId) {
    await notifyProjectSubmitted({
      projectId: id,
      projectTitle: updatedProject.title,
      ownerId: access.row.user_id,
      developerId: access.row.assigned_developer_id,
      submissionId,
      submissionVersion: submittedObj.submissionVersion ?? updatedProject.submission?.briefVersion ?? 1,
    });
    await createInAppNotification({
      recipientId: access.row.user_id,
      projectId: id,
      type: "new_project",
      eventType: "project_submitted",
      title: `Project submitted: ${updatedProject.title}`,
      detail: "Your project brief has been submitted for admin review.",
      href: `/projects/${id}`,
      dedupeKey: `submission:${submissionId}:submitted`,
    });
  }

  return NextResponse.json({ success: true, data: { project: updatedProject, submission }, error: null });
});
