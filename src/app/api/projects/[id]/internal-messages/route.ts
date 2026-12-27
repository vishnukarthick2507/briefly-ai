import { NextResponse } from "next/server";
import { dbError } from "@/lib/server/api";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

// Schema for message content
const messageSchema = z.object({
  content: z.string().min(1).max(5000),
});

// GET: Get internal team messages for a project
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }
    if ((user as { is_anonymous?: boolean }).is_anonymous) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    // Get profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, full_name")
      .eq("id", user.id)
      .single();

    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    // Check project access - only admins and assigned developers
    const { data: project, error: projError } = await supabase
      .from("projects")
      .select("user_id, assigned_developer_id")
      .eq("id", id)
      .maybeSingle();

    if (projError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check if user is admin or assigned developer
    const isAdmin = profile.role === "admin";
    const isAssignedDeveloper = project.assigned_developer_id === user.id;

    if (!isAdmin && !isAssignedDeveloper) {
      return NextResponse.json({ error: "Forbidden - internal messages are for admins and assigned developers only" }, { status: 403 });
    }

    // Fetch internal messages
    const { data: messages, error } = await supabase
      .from("internal_team_messages")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: true });

    if (error) throw error;

    return NextResponse.json({ success: true, messages });
  } catch (error) {
    return dbError("internal-messages/get", error as { message?: string; code?: string });
  }
}

// POST: Send internal team message
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }
    if ((user as { is_anonymous?: boolean }).is_anonymous) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    // Get profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role, full_name")
      .eq("id", user.id)
      .single();

    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    // Check if user is admin or assigned developer
    const { data: project, error: projError } = await supabase
      .from("projects")
      .select("user_id, assigned_developer_id")
      .eq("id", id)
      .maybeSingle();

    if (projError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isAdmin = profile.role === "admin";
    const isAssignedDeveloper = project.assigned_developer_id === user.id;

    if (!isAdmin && !isAssignedDeveloper) {
      return NextResponse.json({ error: "Forbidden - internal messages are for admins and assigned developers only" }, { status: 403 });
    }

    // Parse message content
    const body = await request.json();
    const validation = messageSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json({ error: validation.error.issues[0].message }, { status: 400 });
    }

    const { content } = validation.data;

    // The message is addressed to the other side of the admin/developer team.
    const recipientRole = isAdmin ? "developer" : "admin";

    // Insert internal message
    const { data, error } = await supabase
      .from("internal_team_messages")
      .insert({
        project_id: id,
        sender_id: user.id,
        recipient_role: recipientRole,
        content,
      })
      .select()
      .single();

    if (error) throw error;

    // Notify the other party (admin or developer)
    try {
      await supabase.rpc("append_audit_event", {
        p_project_id: id,
        p_event_type: "internal_message",
        p_title: "Internal message",
        p_detail: `Message from ${profile.full_name ?? "Unknown"} to ${recipientRole}`,
        p_metadata: { message_id: data.id, sender_role: profile.role, recipientRole: recipientRole },
      });
    } catch {
      // Non-critical - continue
    }

    return NextResponse.json({ success: true, message: data });
  } catch (error) {
    return dbError("internal-messages/post", error as { message?: string; code?: string });
  }
}