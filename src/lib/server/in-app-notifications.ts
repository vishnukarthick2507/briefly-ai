import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Allowed enum values in public.notifications.type CHECK constraint. */
export type DbNotificationType =
  | "client_message"
  | "admin_message"
  | "developer_message"
  | "internal_message"
  | "project_accepted"
  | "developer_assigned"
  | "new_project";

export interface CreateInAppNotificationInput {
  recipientId: string | null | undefined;
  projectId: string;
  type: DbNotificationType;
  eventType: string;
  title: string;
  detail: string;
  href?: string;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Inserts a persistent, deduplicated in-app notification into public.notifications.
 * Never throws: notification failures are logged so the primary business write
 * always succeeds cleanly.
 */
export async function createInAppNotification(
  input: CreateInAppNotificationInput,
): Promise<boolean> {
  if (!input.recipientId) return false;
  try {
    const admin = createSupabaseAdminClient();

    if (input.dedupeKey) {
      const { data: existing } = await admin
        .from("notifications")
        .select("id")
        .eq("recipient_id", input.recipientId)
        .eq("project_id", input.projectId)
        .contains("metadata", { dedupeKey: input.dedupeKey })
        .limit(1);
      if (existing && existing.length > 0) {
        return false;
      }
    }

    const { error } = await admin.from("notifications").insert({
      recipient_id: input.recipientId,
      project_id: input.projectId,
      type: input.type,
      title: input.title.slice(0, 180),
      detail: input.detail.slice(0, 1000),
      read: false,
      metadata: {
        ...(input.metadata ?? {}),
        eventType: input.eventType,
        href: input.href ?? `/projects/${input.projectId}`,
        ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
      },
    });
    if (error) {
      console.error(
        JSON.stringify({
          scope: "in_app_notifications",
          error: error.message.slice(0, 200),
          eventType: input.eventType,
        }),
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error(
      JSON.stringify({
        scope: "in_app_notifications",
        error: err instanceof Error ? err.message.slice(0, 200) : "unknown",
        eventType: input.eventType,
      }),
    );
    return false;
  }
}
