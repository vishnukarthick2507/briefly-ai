import { NextResponse } from "next/server";
import { route, parseJson, requireAdmin, requireUser, dbError, ApiError, appendAudit } from "@/lib/server/api";
import { notifySubmissionDecision, notifyDeveloperAssigned } from "@/lib/server/notifications";
import { handoverDecisionSchema } from "@/lib/workflow/schemas";
import { z } from "zod";

const reviewSchema = handoverDecisionSchema.extend({
  developerId: z.string().uuid().optional(),
});

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  requireAdmin(ctx);
  const body = await parseJson(request, reviewSchema);

  const { data: project, error: projectError } = await ctx.supabase
    .from("projects").select("title, user_id, status, assigned_developer_id").eq("id", id).maybeSingle();
  if (projectError) dbError("projects.lookup", projectError);
  if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found.");

  if (!["submitted_for_review", "developer_clarification_required"].includes(project.status)) {
    throw new ApiError(409, "CONFLICT", "This project is not awaiting a review decision.");
  }
  const { count: openClarifications, error: clarificationError } = await ctx.supabase
    .from("developer_clarification_requests").select("id", { count: "exact", head: true })
    .eq("project_id", id).eq("status", "open");
  if (clarificationError) dbError("clarifications.lookup", clarificationError);
  if ((openClarifications ?? 0) > 0) throw new ApiError(409, "CONFLICT", "Resolve open clarification requests before deciding.");

  if (body.decision === "accepted" && !body.developerId) {
    throw new ApiError(400, "VALIDATION_ERROR", "Select Team 1 or Team 2 before accepting this project.");
  }

  let developerName: string | null = null;
  if (body.decision === "accepted" && body.developerId) {
    const { data: developer, error: developerError } = await ctx.supabase
      .from("profiles").select("id, full_name, role").eq("id", body.developerId).maybeSingle();
    if (developerError) dbError("profiles.lookup_assignee", developerError);
    if (!developer || developer.role !== "developer") {
      throw new ApiError(400, "VALIDATION_ERROR", "Choose a valid developer team.");
    }
    developerName = developer.full_name || "Developer team";
  }

  const { data: submission, error: submissionError } = await ctx.supabase
    .from("project_submissions").select("id, submission_version, decision")
    .eq("project_id", id).order("submission_version", { ascending: false }).limit(1).maybeSingle();
  if (submissionError) dbError("submissions.lookup", submissionError);
  if (!submission) throw new ApiError(404, "NOT_FOUND", "Submission not found.");
  if (submission.decision) throw new ApiError(409, "CONFLICT", "This submission has already been decided.");

  const decidedAt = new Date().toISOString();
  const { data: updatedSubmission, error: updateSubmissionError } = await ctx.supabase
    .from("project_submissions")
    .update({ decision: body.decision, decision_reason: body.reason?.trim() || null, decided_by: ctx.user.id, decided_at: decidedAt })
    .eq("id", submission.id).is("decision", null).select("id").maybeSingle();
  if (updateSubmissionError) dbError("submissions.decide", updateSubmissionError);
  if (!updatedSubmission) throw new ApiError(409, "CONFLICT", "This submission has already been decided.");

  const assignedAt = body.decision === "accepted" ? decidedAt : null;
  const { error: updateProjectError } = await ctx.supabase
    .from("projects")
    .update({
      status: body.decision,
      ...(body.decision === "accepted" ? { assigned_developer_id: body.developerId, assigned_at: assignedAt } : {}),
    })
    .eq("id", id);
  if (updateProjectError) dbError("projects.review_status", updateProjectError);

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: body.decision === "accepted" ? "handover_accepted" : "handover_rejected",
    title: body.decision === "accepted" ? "Handover accepted" : "Handover rejected",
    detail: body.decision === "accepted" ? `Accepted and assigned to ${developerName}.` : body.reason?.trim() ?? "",
  });

  if (body.decision === "accepted" && body.developerId) {
    const messageContent = `Your project has been accepted and assigned to ${developerName}. The ${developerName} team can now review your full project brief and requirements. You can message the team directly in this shared project conversation.`;
    const { error: messageError } = await ctx.supabase.from("project_messages").insert({
      project_id: id, sender_id: ctx.user.id, role: "admin", content: messageContent,
    });
    if (messageError) console.error("Failed to post client assignment message:", messageError);

    await notifyDeveloperAssigned({
      projectId: id,
      projectTitle: project.title as string,
      developerId: body.developerId,
      assignedAt: assignedAt as string,
    });
  }

  await notifySubmissionDecision({
    projectId: id, projectTitle: project.title as string, ownerId: project.user_id as string,
    submissionId: submission.id, submissionVersion: submission.submission_version,
    decision: body.decision, reason: body.reason ?? null,
  });

  return NextResponse.json({
    success: true,
    data: { decision: body.decision, status: body.decision, developerId: body.decision === "accepted" ? body.developerId : null, developerName },
    error: null,
  });
});
