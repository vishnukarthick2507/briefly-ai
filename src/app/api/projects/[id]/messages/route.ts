import { NextResponse } from "next/server";
import { dbError } from "@/lib/server/api";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

// Schema for message content
const messageSchema = z.object({
  content: z.string().min(1).max(5000),
});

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

    // Check project access
    const { data: project, error: projError } = await supabase
      .from("projects")
      .select("user_id, status, assigned_developer_id")
      .eq("id", id)
      .maybeSingle();

    if (projError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check membership
    const { data: membership } = await supabase
      .from("project_members")
      .select("role")
      .eq("project_id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = profile.role;
    const isProjectOwner = project.user_id === user.id;
    const isAssignedDeveloper = project.assigned_developer_id === user.id;

    // Determine who can read messages
    let canRead = false;
    const query = supabase.from("project_messages").select("*").eq("project_id", id);

    if (userRole === "admin") {
      // Admins are not project members. They can read all messages.
      canRead = true;
    } else if (userRole === "client") {
      // Clients can read messages in their own project only.
      canRead = isProjectOwner || Boolean(membership);
    } else if (userRole === "developer") {
      // Developers can read messages in assigned projects only.
      canRead = isAssignedDeveloper || membership?.role === "owner" || membership?.role === "editor";
    }

    if (!canRead) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: messages, error } = await query.order("created_at", { ascending: true });

    if (error) throw error;

    const { data: readRows } = await supabase
      .from("message_read_state")
      .select("message_id")
      .eq("project_id", id)
      .eq("user_id", user.id);

    return NextResponse.json({
      success: true,
      messages,
      role: userRole,
      userId: user.id,
      readMessageIds: (readRows ?? []).map((row: { message_id: string }) => row.message_id),
    });
  } catch (error) {
    return dbError("messages/get", error as { message?: string; code?: string });
  }
}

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

    // Check project access
    const { data: project, error: projError } = await supabase
      .from("projects")
      .select("user_id, status, assigned_developer_id")
      .eq("id", id)
      .maybeSingle();

    if (projError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check membership
    const { data: membership } = await supabase
      .from("project_members")
      .select("role")
      .eq("project_id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = profile.role;

    // Determine if user can send messages
    let canSend = false;

    if (userRole === "client") {
      // Clients can send messages in their own project
      canSend = project.user_id === user.id || Boolean(membership);
    } else if (userRole === "admin") {
      // Admins are not project members. They can send messages to any project.
      canSend = true;
    } else if (userRole === "developer") {
      // Developers can send messages in assigned projects only
      const isAssigned = project.assigned_developer_id === user.id;
      if (isAssigned) {
        canSend = true;
      } else {
        return NextResponse.json({ error: "Forbidden - not assigned to this project" }, { status: 403 });
      }
    }

    if (!canSend) {
      return NextResponse.json({ error: "Forbidden - you cannot send messages to this project" }, { status: 403 });
    }

    // Parse message content
    const body = await request.json();
    const validation = messageSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json({ error: validation.error.issues[0].message }, { status: 400 });
    }

    const { content } = validation.data;

    // Insert message
    const { data, error } = await supabase
      .from("project_messages")
      .insert({
        project_id: id,
        sender_id: user.id,
        role: userRole,
        content,
      })
      .select()
      .single();

    if (error) throw error;

    // Notify appropriate users (admin, assigned developer)
    // We'll use a simple approach - append audit event
    try {
      const senderDetail = profile.full_name || "Unknown";
      await supabase.rpc("append_audit_event", {
        p_project_id: id,
        p_event_type: "new_message",
        p_title: "New message",
        p_detail: `Message from ${senderDetail}`,
        p_metadata: { message_id: data.id, sender_role: userRole },
      });
    } catch {
      // Non-critical - continue
    }

    return NextResponse.json({ success: true, message: data });
  } catch (error) {
    return dbError("messages/post", error as { message?: string; code?: string });
  }
}
