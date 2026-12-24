import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  renderEmailTemplate,
  type EmailTemplateData,
  type NotificationType,
  type RenderedEmail,
} from "@/lib/email/templates";

export interface NotificationInput {
  type: NotificationType;
  recipientEmail: string;
  recipientName?: string | null;
  userId?: string | null;
  projectId?: string | null;
  idempotencyKey: string;
  data?: EmailTemplateData;
  metadata?: Record<string, unknown>;
}

export interface NotificationResult {
  status: "sent" | "failed" | "not_configured" | "duplicate";
  notificationId?: string;
  providerMessageId?: string;
  error?: string;
}

interface ProviderConfig {
  provider: "resend";
  apiKey: string;
  from: string;
  apiUrl: string;
  maxAttempts: number;
  timeoutMs: number;
}

function providerConfig(): ProviderConfig | null {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const provider = (process.env.EMAIL_PROVIDER ?? "resend").toLowerCase();
  if (provider !== "resend" || !apiKey || !from) return null;
  const maxAttempts = Number(process.env.EMAIL_MAX_ATTEMPTS ?? 3);
  const timeoutMs = Number(process.env.EMAIL_TIMEOUT_MS ?? 8000);
  return {
    provider: "resend",
    apiKey,
    from,
    apiUrl: (process.env.EMAIL_API_URL ?? "https://api.resend.com/emails").replace(/\/$/, ""),
    maxAttempts: Number.isFinite(maxAttempts) && maxAttempts > 0 ? Math.min(5, Math.floor(maxAttempts)) : 3,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.floor(timeoutMs) : 8000,
  };
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendThroughResend(
  config: ProviderConfig,
  rendered: RenderedEmail,
  input: NotificationInput,
): Promise<{ messageId?: string }> {
  let lastError = "Email provider request failed";
  for (let attempt = 1; attempt <= config.maxAttempts; attempt += 1) {
    try {
      const response = await fetch(config.apiUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": input.idempotencyKey.slice(0, 200),
        },
        body: JSON.stringify({
          from: config.from,
          to: [input.recipientEmail],
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        }),
        signal: AbortSignal.timeout(config.timeoutMs),
      });
      if (response.ok) {
        const body = (await response.json().catch(() => ({}))) as { id?: unknown };
        return { messageId: typeof body.id === "string" ? body.id : undefined };
      }
      const text = await response.text().catch(() => "");
      lastError = `Email provider returned HTTP ${response.status}: ${text.slice(0, 160)}`;
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message.slice(0, 200) : "Email provider request failed";
    }
    if (attempt < config.maxAttempts) {
      await sleep(Math.min(4000, 300 * 2 ** (attempt - 1)));
    }
  }
  throw new Error(lastError);
}

/**
 * Persists a notification record and sends it through the configured provider.
 * Delivery is only marked "sent" after the provider accepts the request.
 * Missing provider configuration is recorded as "not_configured"; it is never
 * reported as sent. Errors are returned, not thrown, so a business action that
 * already committed is not lost.
 */
export async function sendNotification(input: NotificationInput): Promise<NotificationResult> {
  const email = input.recipientEmail.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { status: "failed", error: "A valid recipient email is required." };
  }

  const rendered = renderEmailTemplate(input.type, {
    ...input.data,
    recipientName: input.data?.recipientName ?? input.recipientName,
  });
  const config = providerConfig();

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch (error) {
    console.error(
      JSON.stringify({
        scope: "email",
        error: "storage_not_configured",
        type: input.type,
        message: error instanceof Error ? error.message.slice(0, 160) : "unknown",
      }),
    );
    return {
      status: "failed",
      error: "Email delivery storage is not configured on this server.",
    };
  }

  // Claim the idempotency key. A second call for the same logical event never
  // sends another email once it has been sent or queued.
  const { data: inserted, error: insertError } = await admin
    .from("email_notifications")
    .insert({
      user_id: input.userId ?? null,
      project_id: input.projectId ?? null,
      type: input.type,
      recipient_email: email,
      recipient_name: input.recipientName ?? null,
      subject: rendered.subject,
      status: "pending",
      provider: config?.provider ?? (process.env.EMAIL_PROVIDER ?? "resend"),
      idempotency_key: input.idempotencyKey,
      metadata: input.metadata ?? {},
    })
    .select("id, status")
    .single();

  let notificationId: string;
  if (insertError) {
    if (!/duplicate key/i.test(insertError.message)) {
      console.error(
        JSON.stringify({ scope: "email", error: "record_insert_failed", type: input.type }),
      );
      return { status: "failed", error: "Could not store the notification record." };
    }
    const { data: existing } = await admin
      .from("email_notifications")
      .select("id, status")
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle();
    if (!existing) {
      return { status: "failed", error: "Could not load the notification record." };
    }
    if (existing.status === "sent") {
      return { status: "duplicate", notificationId: existing.id as string };
    }
    if (existing.status === "pending") {
      return { status: "duplicate", notificationId: existing.id as string };
    }
    notificationId = existing.id as string;
  } else {
    notificationId = inserted!.id as string;
  }

  if (!config) {
    await admin
      .from("email_notifications")
      .update({
        status: "not_configured",
        last_error: "Email provider credentials are not configured.",
      })
      .eq("id", notificationId);
    return {
      status: "not_configured",
      notificationId,
      error: "Email provider credentials are not configured.",
    };
  }

  try {
    const sent = await sendThroughResend(config, rendered, input);
    await admin
      .from("email_notifications")
      .update({
        status: "sent",
        provider: config.provider,
        provider_message_id: sent.messageId ?? null,
        attempts: config.maxAttempts,
        last_error: null,
        sent_at: new Date().toISOString(),
      })
      .eq("id", notificationId);
    return { status: "sent", notificationId, providerMessageId: sent.messageId };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 400) : "Email provider request failed";
    await admin
      .from("email_notifications")
      .update({
        status: "failed",
        provider: config.provider,
        attempts: config.maxAttempts,
        last_error: message,
      })
      .eq("id", notificationId);
    console.error(
      JSON.stringify({
        scope: "email",
        error: "provider_failed",
        type: input.type,
        message: message.slice(0, 160),
      }),
    );
    return { status: "failed", notificationId, error: message };
  }
}

/** Retries a failed or unconfigured notification using its stored record. */
export async function retryNotification(notificationId: string): Promise<NotificationResult> {
  const admin = createSupabaseAdminClient();
  const { data: row, error } = await admin
    .from("email_notifications")
    .select("*")
    .eq("id", notificationId)
    .maybeSingle();
  if (error || !row) {
    return { status: "failed", error: "Notification record was not found." };
  }
  if (row.status === "sent") {
    return { status: "duplicate", notificationId };
  }

  // Reset to failed so sendNotification can claim the same idempotency key.
  await admin
    .from("email_notifications")
    .update({ status: "failed", last_error: null })
    .eq("id", notificationId);

  const metadata = (row.metadata ?? {}) as { templateData?: EmailTemplateData; recipientName?: string };
  const result = await sendNotification({
    type: row.type as NotificationType,
    recipientEmail: row.recipient_email as string,
    recipientName: (row.recipient_name as string | null) ?? metadata.recipientName,
    userId: (row.user_id as string | null) ?? null,
    projectId: (row.project_id as string | null) ?? null,
    idempotencyKey: row.idempotency_key as string,
    data: metadata.templateData ?? {},
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
  });
  return result.notificationId ? result : { ...result, notificationId };
}
