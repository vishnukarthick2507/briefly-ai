import { dbError, jsonOk, requireAdmin, requireUser, route } from "@/lib/server/api";

/**
 * Admin email delivery records. Only administrators may read the list.
 * The response is ordered newest first and uses the standard JSON envelope.
 */
export const GET = route(async () => {
  const ctx = await requireUser();
  requireAdmin(ctx);

  const { data, error } = await ctx.supabase
    .from("email_notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) dbError("admin.notifications.list", error);

  return jsonOk(data ?? []);
});
