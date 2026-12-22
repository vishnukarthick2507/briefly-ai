import { NextResponse } from "next/server";
import { route, requireUser, requireAdmin, dbError } from "@/lib/server/api";

export const GET = route(async () => {
  const ctx = await requireUser();
  await requireAdmin(ctx);
  const { data, error } = await ctx.supabase
    .from("email_notifications")
    .select("id, type, recipient_email, subject, status, provider, attempts, last_error, project_id, created_at, sent_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) dbError("email_notifications.list", error);
  return NextResponse.json({ success: true, data: data ?? [], error: null });
});
