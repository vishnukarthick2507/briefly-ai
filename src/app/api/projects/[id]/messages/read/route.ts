import { NextResponse } from "next/server";
import { z } from "zod";
import {
  route,
  parseJson,
  requireAdmin,
  requireCustomer,
  requireUser,
  dbError,
  ApiError,
  uuidParam,
} from "@/lib/server/api";
import { requireProjectAccess } from "@/lib/server/project-repo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const markReadSchema = z.object({
  messageIds: z.array(z.string().uuid()).min(1).max(200),
});

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  uuidParam(id, "project ID");

  const adminView = new URL(request.url).searchParams.get("admin") === "1";
  const ctx = adminView ? await requireUser() : await requireCustomer();
  if (adminView) {
    requireAdmin(ctx);
    ctx.profile.role = "admin";
  }

  const isDeveloper = !adminView && !ctx.isAnonymous && ctx.profile.role === "developer";
  const dataClient = adminView || isDeveloper ? createSupabaseAdminClient() : ctx.supabase;

  if (isDeveloper) {
    const { data: project } = await dataClient
      .from("projects")
      .select("assigned_developer_id")
      .eq("id", id)
      .maybeSingle();
    if (!project || project.assigned_developer_id !== ctx.user.id) {
      throw new ApiError(403, "FORBIDDEN", "This project is not assigned to your developer team.");
    }
  } else if (!adminView) {
    await requireProjectAccess(ctx.supabase, id, ctx.profile);
  }

  const body = await parseJson(request, markReadSchema);
  const uniqueIds = Array.from(new Set(body.messageIds));

  const { data: existing, error: lookupError } = await dataClient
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

  const { error } = await dataClient
    .from("message_read_state")
    .upsert(rows, { onConflict: "project_id,user_id,message_id" });

  if (error) dbError("messages/read", error);

  return NextResponse.json({ success: true, data: { marked: rows.length }, error: null });
});
