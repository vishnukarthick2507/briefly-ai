import { NextResponse } from "next/server";
import { route, parseJson, requireUser, dbError } from "@/lib/server/api";
import { notifySubmissionDecision } from "@/lib/server/notifications";
import { handoverDecisionSchema } from "@/lib/workflow/schemas";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }

  const body = await parseJson(request, handoverDecisionSchema);

  const { data: projectRow } = await ctx.supabase
    .from("projects")
    .select("title, user_id")
    .eq("id", id)
    .maybeSingle();
  if (!projectRow) dbError("projects.lookup", { message: "PROJECT_NOT_FOUND" });

  const { data: reviewed, error: reviewError } = await ctx.supabase.rpc("review_project_submission", {
    p_project_id: id,
    p_decision: body.decision,
    p_reason: body.reason ?? null,
  });
  if (reviewError || !reviewed) dbError("review_project_submission", reviewError);
  const result = reviewed as {
    submissionId: string;
    submissionVersion: number;
    decision: "accepted" | "rejected";
    status: string;
  };

  await notifySubmissionDecision({
    projectId: id,
    projectTitle: projectRow.title as string,
    ownerId: projectRow.user_id as string,
    submissionId: result.submissionId,
    submissionVersion: result.submissionVersion,
    decision: result.decision,
    reason: body.reason ?? null,
  });

  const newStatus = result.status;
  return NextResponse.json({ success: true, data: { decision: body.decision, status: newStatus }, error: null });
});
