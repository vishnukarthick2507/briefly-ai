import { NextResponse } from "next/server";
import { dbError, requireUser, requireAdmin } from "@/lib/server/api";
import { z } from "zod";

const messageSchema = z.object({ content: z.string().min(1).max(5000) });

async function getInternalContext() {
  const ctx = await requireUser();
  // Public hackathon admin sessions are anonymous; elevate only on the server.
  if (ctx.isAnonymous || ctx.profile.role === "admin") {
    requireAdmin(ctx);
    ctx.profile.role = "admin";
  } else if (ctx.profile.role !== "developer") {
    return null;
  }
  return ctx;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getInternalContext();
    if (!ctx) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const { id } = await params;
    const { data: project, error: projectError } = await ctx.supabase
      .from("projects").select("assigned_developer_id").eq("id", id).maybeSingle();
    if (projectError) throw projectError;
    if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    const isAdmin = ctx.profile.role === "admin";
    if (!isAdmin && project.assigned_developer_id !== ctx.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { data: messages, error } = await ctx.supabase
      .from("internal_team_messages").select("*").eq("project_id", id).order("created_at", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ success: true, messages });
  } catch (error) {
    return dbError("internal-messages/get", error as { message?: string; code?: string });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await getInternalContext();
    if (!ctx) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const { id } = await params;
    const { data: project, error: projectError } = await ctx.supabase
      .from("projects").select("assigned_developer_id").eq("id", id).maybeSingle();
    if (projectError) throw projectError;
    if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    const isAdmin = ctx.profile.role === "admin";
    if (!isAdmin && project.assigned_developer_id !== ctx.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await request.json();
    const validation = messageSchema.safeParse(body);
    if (!validation.success) return NextResponse.json({ error: validation.error.issues[0].message }, { status: 400 });
    const recipientRole = isAdmin ? "developer" : "admin";
    const { data, error } = await ctx.supabase.from("internal_team_messages").insert({
      project_id: id, sender_id: ctx.user.id, recipient_role: recipientRole, content: validation.data.content,
    }).select().single();
    if (error) throw error;
    return NextResponse.json({ success: true, message: data });
  } catch (error) {
    return dbError("internal-messages/post", error as { message?: string; code?: string });
  }
}
