import { requireProjectAccess, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { respondClarificationSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string; cid: string }> }) => {
  const { id, cid } = await context.params;
  const ctx = await requireUser();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  const body = await parseJson(request, respondClarificationSchema);

  const { data: inserted, error } = await ctx.supabase
    .from("clarification_responses")
    .insert({
      request_id: cid,
      project_id: id,
      responded_by: ctx.user.id,
      responded_by_name: ctx.profile.full_name,
      message: body.message,
    })
    .select("*")
    .single();
  if (error || !inserted) throw new Error(error?.message ?? "Response failed");

  // The clarification request is marked responded by a database trigger
  // when the response row above is inserted. No direct update is needed.

  // Return project to submitted_for_review. Supabase returns errors as values,
  // not exceptions, so inspect the returned error explicitly.
  const { error: statusError } = await ctx.supabase
    .from("projects")
    .update({ status: "submitted_for_review" })
    .eq("id", id);
  if (statusError) {
    throw new Error(statusError.message);
  }

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "clarification_responded",
    title: "Clarification responded",
    detail: body.message.slice(0, 200),
  });

  return NextResponse.json({ success: true, data: inserted, error: null }, { status: 201 });
});