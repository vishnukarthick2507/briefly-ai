import { NextResponse } from "next/server";
import { z } from "zod";
import { dbError, parseJson, requireCustomer, route } from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const markReadSchema = z.union([
  z.object({ id: z.string().uuid() }),
  z.object({ markAll: z.literal(true) }),
]);

/**
 * Lists persistent notifications for the authenticated user (including guest clients).
 * Strictly scoped to recipient_id === ctx.user.id.
 */
export const GET = route(async () => {
  const ctx = await requireCustomer();
  const admin = createSupabaseAdminClient();

  const { data: rows, error } = await admin
    .from("notifications")
    .select("id, project_id, type, title, detail, metadata, read, created_at")
    .eq("recipient_id", ctx.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) dbError("notifications.list", error);

  const notifications = (rows ?? []).map((row) => {
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    return {
      id: row.id as string,
      projectId: (row.project_id as string | null) ?? null,
      type: row.type as string,
      eventType: typeof meta.eventType === "string" ? meta.eventType : (row.type as string),
      title: row.title as string,
      detail: row.detail as string,
      href:
        typeof meta.href === "string"
          ? meta.href
          : row.project_id
            ? `/projects/${row.project_id}`
            : "/dashboard",
      read: Boolean(row.read),
      createdAt: row.created_at as string,
    };
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  return NextResponse.json({
    success: true,
    data: {
      notifications,
      unreadCount,
    },
    error: null,
  });
});

/** Marks one notification or all notifications as read for the current user only. */
export const PATCH = route(async (request: Request) => {
  const ctx = await requireCustomer();
  const body = await parseJson(request, markReadSchema);
  const admin = createSupabaseAdminClient();

  if ("markAll" in body) {
    const { error } = await admin
      .from("notifications")
      .update({ read: true })
      .eq("recipient_id", ctx.user.id)
      .eq("read", false);
    if (error) dbError("notifications.mark_all_read", error);
  } else {
    const { error } = await admin
      .from("notifications")
      .update({ read: true })
      .eq("id", body.id)
      .eq("recipient_id", ctx.user.id);
    if (error) dbError("notifications.mark_read", error);
  }

  const { count } = await admin
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", ctx.user.id)
    .eq("read", false);

  return NextResponse.json({
    success: true,
    data: { unreadCount: count ?? 0 },
    error: null,
  });
});
