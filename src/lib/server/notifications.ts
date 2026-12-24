import { sendNotification } from "@/lib/email/service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

interface Contact {
  id: string;
  name: string;
  email: string;
}

async function contact(userId: string | null | undefined): Promise<Contact | null> {
  if (!userId) return null;
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("profiles")
      .select("id, full_name, email")
      .eq("id", userId)
      .maybeSingle();
    if (!data?.email) return null;
    return {
      id: data.id as string,
      name: (data.full_name as string | null) ?? "",
      email: data.email as string,
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        scope: "notifications",
        error: "contact_lookup_failed",
        message: error instanceof Error ? error.message.slice(0, 160) : "unknown",
      }),
    );
    return null;
  }
}

async function safeNotify(input: Parameters<typeof sendNotification>[0]): Promise<void> {
  try {
    const result = await sendNotification(input);
    if (result.status === "failed") {
      console.error(
        JSON.stringify({
          scope: "notifications",
          type: input.type,
          status: result.status,
          error: result.error?.slice(0, 160),
        }),
      );
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        scope: "notifications",
        type: input.type,
        error: error instanceof Error ? error.message.slice(0, 160) : "unknown",
      }),
    );
  }
}

export async function notifyProjectSubmitted(input: {
  projectId: string;
  projectTitle: string;
  ownerId: string;
  developerId: string | null;
  submissionId: string;
  submissionVersion: number;
}): Promise<void> {
  const owner = await contact(input.ownerId);
  if (owner) {
    const data = {
      recipientName: owner.name,
      projectTitle: input.projectTitle,
      submissionVersion: input.submissionVersion,
    };
    await safeNotify({
      type: "submission_confirmation",
      recipientEmail: owner.email,
      recipientName: owner.name,
      userId: owner.id,
      projectId: input.projectId,
      idempotencyKey: `submission:${input.submissionId}:confirmation`,
      data,
      metadata: { templateData: data },
    });
  }
  const developer = await contact(input.developerId);
  if (developer) {
    const data = {
      recipientName: developer.name,
      projectTitle: input.projectTitle,
      submissionVersion: input.submissionVersion,
    };
    await safeNotify({
      type: "developer_review_assignment",
      recipientEmail: developer.email,
      recipientName: developer.name,
      userId: developer.id,
      projectId: input.projectId,
      idempotencyKey: `submission:${input.submissionId}:developer`,
      data,
      metadata: { templateData: data },
    });
  }
  // Notify every eligible admin.
  try {
    const admin = createSupabaseAdminClient();
    const { data: admins } = await admin
      .from("profiles")
      .select("id, full_name, email")
      .eq("role", "admin");
    if (admins && admins.length > 0) {
      const data = {
        projectTitle: input.projectTitle,
        submissionVersion: input.submissionVersion,
      };
      for (const adminUser of admins) {
        if (adminUser.email) {
          await safeNotify({
            type: "admin_submission",
            recipientEmail: adminUser.email,
            recipientName: adminUser.full_name ?? adminUser.email,
            userId: adminUser.id,
            projectId: input.projectId,
            idempotencyKey: `submission:${input.submissionId}:admin:${adminUser.id}`,
            data,
            metadata: { templateData: data },
          });
        }
      }
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        scope: "notifications",
        error: "admin_notification_failed",
        message: error instanceof Error ? error.message.slice(0, 160) : "unknown",
      }),
    );
  }
}

export async function notifyDeveloperAssigned(input: {
  projectId: string;
  projectTitle: string;
  developerId: string;
  assignedAt: string;
}): Promise<void> {
  const developer = await contact(input.developerId);
  if (!developer) return;
  const data = { recipientName: developer.name, projectTitle: input.projectTitle };
  await safeNotify({
    type: "developer_review_assignment",
    recipientEmail: developer.email,
    recipientName: developer.name,
    userId: developer.id,
    projectId: input.projectId,
    idempotencyKey: `developer_assignment:${input.projectId}:${input.developerId}:${input.assignedAt}`,
    data,
    metadata: { templateData: data },
  });
}

export async function notifyClarificationRequested(input: {
  projectId: string;
  projectTitle: string;
  ownerId: string;
  requestId: string;
  subject: string;
  message: string;
}): Promise<void> {
  const owner = await contact(input.ownerId);
  if (!owner) return;
  const data = {
    recipientName: owner.name,
    projectTitle: input.projectTitle,
    subject: input.subject,
    message: input.message,
  };
  await safeNotify({
    type: "clarification_requested",
    recipientEmail: owner.email,
    recipientName: owner.name,
    userId: owner.id,
    projectId: input.projectId,
    idempotencyKey: `clarification:${input.requestId}:requested`,
    data,
    metadata: { templateData: data },
  });
}

export async function notifySubmissionDecision(input: {
  projectId: string;
  projectTitle: string;
  ownerId: string;
  submissionId: string;
  submissionVersion: number;
  decision: "accepted" | "rejected";
  reason: string | null;
}): Promise<void> {
  const owner = await contact(input.ownerId);
  if (!owner) return;
  const data = {
    recipientName: owner.name,
    projectTitle: input.projectTitle,
    submissionVersion: input.submissionVersion,
    reason: input.reason,
  };
  await safeNotify({
    type: input.decision === "accepted" ? "submission_accepted" : "submission_rejected",
    recipientEmail: owner.email,
    recipientName: owner.name,
    userId: owner.id,
    projectId: input.projectId,
    idempotencyKey: `submission_review:${input.submissionId}:decision`,
    data,
    metadata: { templateData: data },
  });
}
