import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { handoverDecisionSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }

  const body = await parseJson(request, handoverDecisionSchema);

  // Find latest submission.
  const { data: submission } = await ctx.supabase
    .from("project_submissions")
    .select("id")
    .eq("project_id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (submission) {
    await ctx.supabase
      .from("project_submissions")
      .update({
        decision: body.decision,
        decision_reason: body.reason ?? null,
        decided_by: ctx.user.id,
        decided_at: new Date().toISOString(),
      })
      .eq("id", submission.id);
  }

  const newStatus = body.decision === "accepted" ? "accepted" : "rejected";
  await ctx.supabase.from("projects").update({ status: newStatus }).eq("id", id);

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: body.decision === "accepted" ? "handover_accepted" : "handover_rejected",
    title: body.decision === "accepted" ? "Handover accepted" : "Handover rejected",
    detail: body.reason ?? "",
  });

  return NextResponse.json({ success: true, data: { decision: body.decision, status: newStatus }, error: null });
});
