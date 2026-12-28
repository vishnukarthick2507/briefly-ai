import { NextResponse } from "next/server";
import { z } from "zod";
import {
  route,
  parseJson,
  requireAdmin,
  requireUser,
  dbError,
  ApiError,
  appendAudit,
  uuidParam,
} from "@/lib/server/api";
import { notifySubmissionDecision, notifyDeveloperAssigned } from "@/lib/server/notifications";
import { createInAppNotification } from "@/lib/server/in-app-notifications";
import { handoverDecisionSchema } from "@/lib/workflow/schemas";

const reviewSchema = handoverDecisionSchema.extend({
  developerId: z.string().uuid().optional(),
});

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  uuidParam(id, "project ID");

  const ctx = await requireUser();
  requireAdmin(ctx);
  const body = await parseJson(request, reviewSchema);

  const { data: project, error: projectError } = await ctx.supabase
    .from("projects")
    .select("id, title, user_id, status, assigned_developer_id")
    .eq("id", id)
    .maybeSingle();
  if (projectError) dbError("projects.lookup", projectError);
  if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found.");

  if (!["submitted_for_review", "developer_clarification_required"].includes(project.status)) {
    throw new ApiError(409, "CONFLICT", "This project is not awaiting a review decision.");
  }

  const { count: openClarifications, error: clarificationError } = await ctx.supabase
    .from("developer_clarification_requests")
    .select("id", { count: "exact", head: true })
    .eq("project_id", id)
    .eq("status", "open");
  if (clarificationError) dbError("clarifications.lookup", clarificationError);
  if ((openClarifications ?? 0) > 0) {
    throw new ApiError(
      409,
      "CONFLICT",
      "Resolve open clarification requests before accepting or rejecting this project.",
    );
  }

  if (body.decision === "accepted" && !body.developerId) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Select a developer team (Team 1–Team 10) before accepting this project.",
    );
  }

  let developerName: string | null = null;
  if (body.decision === "accepted" && body.developerId) {
    const { data: developer, error: developerError } = await ctx.supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .eq("id", body.developerId)
      .maybeSingle();
    if (developerError) dbError("profiles.lookup_assignee", developerError);
    if (!developer || developer.role !== "developer") {
      throw new ApiError(400, "VALIDATION_ERROR", "Choose a valid developer team.");
    }
    developerName = developer.full_name || developer.email || "Developer team";
  }

  const { data: submission, error: submissionError } = await ctx.supabase
    .from("project_submissions")
    .select("id, submission_version, decision")
    .eq("project_id", id)
    .order("submission_version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (submissionError) dbError("submissions.lookup", submissionError);
  if (!submission) throw new ApiError(404, "NOT_FOUND", "Submission not found.");
  if (submission.decision) {
    throw new ApiError(409, "CONFLICT", "This submission has already been decided.");
  }

  const decidedAt = new Date().toISOString();
  const reason = body.reason?.trim() || null;

  // Step 1: Atomically claim the submission decision (guarded by .is("decision", null)).
  const { data: updatedSubmission, error: updateSubmissionError } = await ctx.supabase
    .from("project_submissions")
    .update({
      decision: body.decision,
      decision_reason: reason,
      decided_by: ctx.user.id,
      decided_at: decidedAt,
    })
    .eq("id", submission.id)
    .is("decision", null)
    .select("id")
    .maybeSingle();
  if (updateSubmissionError) dbError("submissions.decide", updateSubmissionError);
  if (!updatedSubmission) {
    throw new ApiError(409, "CONFLICT", "This submission has already been decided.");
  }

  // Step 2: Update project status and developer assignment together.
  // If this write fails, roll back the submission decision so the project
  // is never left in a misleading partially accepted state.
  const assignedAt = body.decision === "accepted" ? decidedAt : null;
  const { error: updateProjectError } = await ctx.supabase
    .from("projects")
    .update({
      status: body.decision,
      ...(body.decision === "accepted"
        ? { assigned_developer_id: body.developerId, assigned_at: assignedAt }
        : { assigned_developer_id: null, assigned_at: null }),
    })
    .eq("id", id);

  if (updateProjectError) {
    await ctx.supabase
      .from("project_submissions")
      .update({
        decision: null,
        decision_reason: null,
        decided_by: null,
        decided_at: null,
      })
      .eq("id", submission.id);
    dbError("projects.review_status", updateProjectError);
  }

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: body.decision === "accepted" ? "handover_accepted" : "handover_rejected",
    title: body.decision === "accepted" ? "Handover accepted" : "Handover rejected",
    detail:
      body.decision === "accepted"
        ? `Accepted and assigned to ${developerName}.`
        : reason
          ? `Rejected: ${reason}`
          : "Rejected without an additional note.",
  });

  // Notify client in the shared project conversation so guest clients see it immediately.
  const messageContent =
    body.decision === "accepted"
      ? `Your project has been accepted and assigned to ${developerName}. The development team will now review your requirements. You can communicate directly with your assigned team using this project conversation.`
      : reason
        ? `Your project submission was rejected. Reason: ${reason}. You can review this feedback and reply in this project conversation if you have questions.`
        : "Your project submission was rejected. You can review the status and reply in this project conversation if you have questions.";

  const { error: messageError } = await ctx.supabase.from("project_messages").insert({
    project_id: id,
    sender_id: ctx.user.id,
    role: "admin",
    content: messageContent,
  });
  const conversationNotified = !messageError;
  if (messageError) {
    console.error("Failed to post handover conversation message:", messageError);
  }

  if (body.decision === "accepted" && body.developerId && assignedAt) {
    await notifyDeveloperAssigned({
      projectId: id,
      projectTitle: project.title as string,
      developerId: body.developerId,
      assignedAt,
    });
  }

  await notifySubmissionDecision({
    projectId: id,
    projectTitle: project.title as string,
    ownerId: project.user_id as string,
    submissionId: submission.id,
    submissionVersion: submission.submission_version,
    decision: body.decision,
    reason,
  });

  await createInAppNotification({
    recipientId: project.user_id as string,
    projectId: id,
    type: body.decision === "accepted" ? "project_accepted" : "admin_message",
    eventType: body.decision === "accepted" ? "handover_accepted" : "handover_rejected",
    title:
      body.decision === "accepted"
        ? `Accepted & assigned to ${developerName}`
        : `Submission rejected: ${project.title as string}`,
    detail: messageContent,
    href: `/projects/${id}/conversation`,
    dedupeKey: `handover:${submission.id}:${body.decision}`,
  });

  if (body.decision === "accepted" && body.developerId) {
    await createInAppNotification({
      recipientId: body.developerId,
      projectId: id,
      type: "developer_assigned",
      eventType: "developer_assigned",
      title: `New project assigned: ${project.title as string}`,
      detail: `Your team (${developerName}) has been assigned to this project. Open to view requirements and PDF.`,
      href: `/developer/projects/${id}`,
      dedupeKey: `handover:${submission.id}:dev:${body.developerId}`,
    });
  }

  return NextResponse.json({
    success: true,
    data: {
      decision: body.decision,
      status: body.decision,
      developerId: body.decision === "accepted" ? body.developerId : null,
      developerName,
      assignedAt,
      decidedAt,
      reason,
      conversationNotified,
    },
    error: null,
  });
});
