import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { developerClarificationSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }

  const body = await parseJson(request, developerClarificationSchema);

  const { data: inserted, error } = await ctx.supabase
    .from("developer_clarification_requests")
    .insert({
      project_id: id,
      requested_by: ctx.user.id,
      requested_by_name: ctx.profile.full_name,
      subject: body.subject,
      message: body.message,
      status: "open",
    })
    .select("*")
    .single();
  if (error || !inserted) throw new Error(error?.message ?? "Clarification request failed");

  // Set project status to developer_clarification_required (if allowed).
  try {
    await ctx.supabase.from("projects").update({ status: "developer_clarification_required" }).eq("id", id);
  } catch {
    // status transition may fail; ignore
  }

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "clarification_requested",
    title: "Clarification requested",
    detail: body.subject,
  });

  return NextResponse.json({ success: true, data: inserted, error: null }, { status: 201 });
});
