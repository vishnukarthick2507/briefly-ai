import { NextResponse } from "next/server";
import { z } from "zod";
import {
  route,
  parseJson,
  dbError,
  requireAdmin,
  requireCustomer,
  requireUser,
  ApiError,
  uuidParam,
} from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadProfileNames } from "@/lib/server/project-repo";
import { createInAppNotification } from "@/lib/server/in-app-notifications";

const messageSchema = z.object({
  content: z.string().trim().min(1, "Enter a message before sending.").max(5000),
});

async function resolveMessageContext(request: Request, projectId: string) {
  const adminView = new URL(request.url).searchParams.get("admin") === "1";
  const ctx = adminView ? await requireUser() : await requireCustomer();
  if (adminView) {
    requireAdmin(ctx);
    ctx.profile.role = "admin";
  }

  const isDeveloper = !adminView && !ctx.isAnonymous && ctx.profile.role === "developer";
  const dataClient = adminView || isDeveloper ? createSupabaseAdminClient() : ctx.supabase;

  const { data: project, error: projError } = await dataClient
    .from("projects")
    .select("user_id, status, assigned_developer_id")
    .eq("id", projectId)
    .maybeSingle();

  if (projError || !project) {
    throw new ApiError(404, "NOT_FOUND", "Project not found.");
  }

  const { data: membership } = await dataClient
    .from("project_members")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", ctx.user.id)
    .maybeSingle();

  const userRole = ctx.profile.role;
  const isOwner = project.user_id === ctx.user.id;
  const isAssignedDeveloper = project.assigned_developer_id === ctx.user.id;

  const allowed = adminView
    ? userRole === "admin"
    : userRole === "developer"
      ? isAssignedDeveloper || membership?.role === "owner" || membership?.role === "editor"
      : userRole === "admin"
        ? true
        : isOwner || Boolean(membership);

  if (!allowed) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to access this conversation.");
  }

  return { ctx, dataClient, project, userRole, adminView, isAssignedDeveloper };
}

export const GET = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    uuidParam(id, "project ID");

    const { ctx, dataClient, project, userRole } = await resolveMessageContext(request, id);

    const { data: messages, error } = await dataClient
      .from("project_messages")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: true });

    if (error) dbError("messages/get", error);

    const senderIds = Array.from(
      new Set((messages ?? []).map((m: { sender_id: string }) => m.sender_id)),
    );
    const names = await loadProfileNames(dataClient, senderIds);

    const enrichedMessages = (messages ?? []).map((m: {
      id: string;
      project_id: string;
      sender_id: string;
      role: "client" | "admin" | "developer";
      content: string;
      created_at: string;
    }) => {
      const profileName = names.get(m.sender_id);
      const fallback =
        m.role === "admin"
          ? "Admin team"
          : m.role === "developer"
            ? "Developer team"
            : "Client";
      return {
        ...m,
        sender_name: profileName && profileName !== "Guest user" ? profileName : fallback,
      };
    });

    const { data: readRows } = await dataClient
      .from("message_read_state")
      .select("message_id")
      .eq("project_id", id)
      .eq("user_id", ctx.user.id);

    const devName = project.assigned_developer_id
      ? (await loadProfileNames(dataClient, [project.assigned_developer_id])).get(
          project.assigned_developer_id,
        ) ?? null
      : null;

    return NextResponse.json({
      success: true,
      messages: enrichedMessages,
      role: userRole,
      userId: ctx.user.id,
      assignedDeveloperName: devName,
      readMessageIds: (readRows ?? []).map((row: { message_id: string }) => row.message_id),
    });
  },
);

export const POST = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    uuidParam(id, "project ID");

    const { ctx, dataClient, project, userRole } = await resolveMessageContext(request, id);
    const validation = await parseJson(request, messageSchema);

    const { data, error } = await dataClient
      .from("project_messages")
      .insert({
        project_id: id,
        sender_id: ctx.user.id,
        role: userRole,
        content: validation.content,
      })
      .select()
      .single();
    if (error) dbError("messages/post", error);

    try {
      await dataClient.rpc("append_audit_event", {
        p_project_id: id,
        p_event_type: "new_message",
        p_title: "New message",
        p_detail: `Message from ${ctx.profile.full_name || userRole}`,
        p_metadata: { message_id: data.id, sender_role: userRole },
      });
    } catch {
      // Message delivery must not fail if optional activity logging fails.
    }

    const senderName =
      ctx.profile.full_name && ctx.profile.full_name !== "Guest user"
        ? ctx.profile.full_name
        : userRole === "admin"
          ? "Admin team"
          : userRole === "developer"
            ? "Developer team"
            : "Client";

    // Generate persistent in-app notification for the relevant recipient(s).
    if (userRole === "developer" || userRole === "admin") {
      await createInAppNotification({
        recipientId: project.user_id as string,
        projectId: id,
        type: userRole === "developer" ? "developer_message" : "admin_message",
        eventType: userRole === "developer" ? "developer_message" : "admin_message",
        title: `New message from ${senderName}`,
        detail: validation.content.slice(0, 240),
        href: `/projects/${id}/conversation`,
        dedupeKey: `msg:${data.id}:owner`,
      });
    } else if (userRole === "client" && project.assigned_developer_id) {
      await createInAppNotification({
        recipientId: project.assigned_developer_id as string,
        projectId: id,
        type: "client_message",
        eventType: "client_message",
        title: "New client message",
        detail: validation.content.slice(0, 240),
        href: `/developer/projects/${id}`,
        dedupeKey: `msg:${data.id}:dev`,
      });
    }

    return NextResponse.json({
      success: true,
      message: {
        ...data,
        sender_name: senderName,
      },
    });
  },
);
