import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireCustomer, dbError, appendAudit } from "@/lib/server/api";
import { reviewDecisionSchema } from "@/lib/workflow/schemas";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string; rid: string }> }) => {
  const { id, rid } = await context.params;
  const ctx = await requireCustomer();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  const body = await parseJson(request, reviewDecisionSchema);

  // Fetch requirement.
  const { data: reqRow } = await ctx.supabase
    .from("requirements")
    .select("id, code, title, status")
    .eq("id", rid)
    .eq("project_id", id)
    .maybeSingle();
  if (!reqRow) {
    return NextResponse.json({ success: false, data: null, error: { code: "NOT_FOUND", message: "Requirement not found." } }, { status: 404 });
  }

  if (reqRow.status === "missing" && body.decision !== "pending") {
    return NextResponse.json(
      { success: false, data: null, error: { code: "CONFLICT", message: "A missing requirement cannot be approved or rejected. Capture the client answer first." } },
      { status: 409 },
    );
  }

  const { error } = await ctx.supabase
    .from("requirements")
    .update({ approval_status: body.decision })
    .eq("id", rid)
    .eq("project_id", id);
  if (error) dbError("requirements.review", error);

  const { error: revisionError } = await ctx.supabase.from("requirement_revisions").insert({
    project_id: id,
    requirement_id: rid,
    changed_by: ctx.user.id,
    change_type: body.decision === "approved" ? "approved" : body.decision === "rejected" ? "rejected" : "reopened",
    after: { approvalStatus: body.decision },
  });
  if (revisionError) dbError("requirement_revisions.insert", revisionError);

  const eventType =
    body.decision === "approved"
      ? "requirement_approved"
      : body.decision === "rejected"
        ? "requirement_rejected"
        : "requirement_reopened";
  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType,
    title: body.decision === "approved" ? "Requirement approved" : body.decision === "rejected" ? "Requirement rejected" : "Requirement reopened",
    detail: `${reqRow.code} · ${reqRow.title}`,
  });

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({ success: true, data: project, error: null });
});