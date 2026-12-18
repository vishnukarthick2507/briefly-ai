import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { developerNoteSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }

  const body = await parseJson(request, developerNoteSchema);

  const { data: inserted, error } = await ctx.supabase
    .from("developer_notes")
    .insert({
      project_id: id,
      author_id: ctx.user.id,
      body: body.body,
    })
    .select("*")
    .single();
  if (error || !inserted) throw new Error(error?.message ?? "Note failed");

  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "developer_note_added",
    title: "Developer note added",
    detail: body.body.slice(0, 200),
  });

  return NextResponse.json({ success: true, data: inserted, error: null }, { status: 201 });
});
