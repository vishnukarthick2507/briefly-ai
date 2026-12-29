import { NextResponse } from "next/server";
import { z } from "zod";
import {
  route,
  parseJson,
  dbError,
  requireTeam,
  requireUser,
  requireAdmin,
  ApiError,
  uuidParam,
} from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadProfileNames } from "@/lib/server/project-repo";

const messageSchema = z.object({
  content: z.string().trim().min(1, "Enter a message before sending.").max(5000),
});

async function getInternalContext(request: Request) {
  const params = new URL(request.url).searchParams;
  const adminView = params.get("admin") === "1";
  const ctx = !adminView && params.get("team") === "1" ? await requireTeam() : await requireUser();

  // Only explicitly requested admin-console calls (?admin=1) or genuine admin
  // accounts elevate to admin. Guest clients must NEVER gain internal-message access.
  if (adminView || ctx.profile.role === "admin") {
    requireAdmin(ctx);
    ctx.profile.role = "admin";
    return { ctx, dataClient: ctx.supabase, isAdmin: true };
  }

  if (!ctx.isAnonymous && ctx.profile.role === "developer") {
    return { ctx, dataClient: createSupabaseAdminClient(), isAdmin: false };
  }

  throw new ApiError(403, "FORBIDDEN", "Internal messages are restricted to admins and assigned developers.");
}

export const GET = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    uuidParam(id, "project ID");

    const { ctx, dataClient, isAdmin } = await getInternalContext(request);
    const { data: project, error: projectError } = await dataClient
      .from("projects")
      .select("assigned_developer_id")
      .eq("id", id)
      .maybeSingle();
    if (projectError) dbError("internal-messages/project", projectError);
    if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found.");

    if (!isAdmin && project.assigned_developer_id !== ctx.user.id) {
      throw new ApiError(403, "FORBIDDEN", "This project is not assigned to your developer team.");
    }

    const { data: messages, error } = await dataClient
      .from("internal_team_messages")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: true });
    if (error) dbError("internal-messages/get", error);

    const names = await loadProfileNames(
      dataClient,
      Array.from(new Set((messages ?? []).map((m: { sender_id: string }) => m.sender_id))),
    );

    return NextResponse.json({
      success: true,
      messages: (messages ?? []).map((m: {
        id: string;
        project_id: string;
        sender_id: string;
        recipient_role: string;
        content: string;
        created_at: string;
      }) => ({
        ...m,
        sender_name: names.get(m.sender_id) ?? (m.recipient_role === "admin" ? "Developer" : "Admin"),
      })),
    });
  },
);

export const POST = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    uuidParam(id, "project ID");

    const { ctx, dataClient, isAdmin } = await getInternalContext(request);
    const { data: project, error: projectError } = await dataClient
      .from("projects")
      .select("assigned_developer_id")
      .eq("id", id)
      .maybeSingle();
    if (projectError) dbError("internal-messages/project", projectError);
    if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found.");

    if (!isAdmin && project.assigned_developer_id !== ctx.user.id) {
      throw new ApiError(403, "FORBIDDEN", "This project is not assigned to your developer team.");
    }

    const validation = await parseJson(request, messageSchema);
    const recipientRole = isAdmin ? "developer" : "admin";

    const { data, error } = await dataClient
      .from("internal_team_messages")
      .insert({
        project_id: id,
        sender_id: ctx.user.id,
        recipient_role: recipientRole,
        content: validation.content,
      })
      .select()
      .single();
    if (error) dbError("internal-messages/post", error);

    return NextResponse.json({
      success: true,
      message: {
        ...data,
        sender_name: isAdmin ? "Admin" : ctx.profile.full_name || "Developer",
      },
    });
  },
);
