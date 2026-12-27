import { NextResponse } from "next/server";
import { route, parseJson, requireCustomer, dbError, ApiError } from "@/lib/server/api";
import { requireProjectAccess } from "@/lib/server/project-repo";
import { z } from "zod";

const markReadSchema = z.object({
  messageIds: z.array(z.string().uuid()).min(1).max(200),
});

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireCustomer();
  await requireProjectAccess(ctx.supabase, id, ctx.profile);

  const body = await parseJson(request, markReadSchema);
  const uniqueIds = Array.from(new Set(body.messageIds));

  const { data: existing, error: lookupError } = await ctx.supabase
    .from("project_messages")
    .select("id")
    .eq("project_id", id)
    .in("id", uniqueIds);
  if (lookupError) dbError("messages/read.lookup", lookupError);
  const validIds = new Set((existing ?? []).map((row: { id: string }) => row.id));
  if (validIds.size !== uniqueIds.length) {
    throw new ApiError(400, "VALIDATION_ERROR", "One or more messages do not belong to this project.");
  }

  const now = new Date().toISOString();
  const rows = uniqueIds.map((messageId) => ({
    project_id: id,
    user_id: ctx.user.id,
    message_id: messageId,
    read_at: now,
  }));

  const { error } = await ctx.supabase
    .from("message_read_state")
    .upsert(rows, { onConflict: "project_id,user_id,message_id" });

  if (error) dbError("messages/read", error);

  return NextResponse.json({ success: true, data: { marked: rows.length }, error: null });
});
