import { NextResponse } from "next/server";
import { route, parseJson, requireUser, dbError, appendAudit } from "@/lib/server/api";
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
      .select("user_id, status")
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
    const isProjectOwner = membership?.role === "owner";
    const isProjectAdmin = membership?.role === "admin";
    const isProjectDeveloper = membership?.role === "developer";

    // Determine who can read messages
    let canRead = false;
    let query = supabase.from("project_messages").select("*").eq("project_id", id);

    if (userRole === "client") {
      // Clients can read messages in their project
      canRead = true;
      query = query.eq("role", "client").or(`role.eq.admin,role.eq.developer`);
    } else if (userRole === "admin") {
      // Admins can read all messages in authorized projects
      if (isProjectOwner || isProjectAdmin) {
        canRead = true;
        // Admins can see all message roles
      } else {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else if (userRole === "developer") {
      // Developers can read messages in assigned projects
      if (isProjectDeveloper || isProjectAdmin) {
        canRead = true;
      } else {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    if (!canRead) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: messages, error } = await query.order("created_at", { ascending: true });

    if (error) throw error;

    return NextResponse.json({ success: true, messages });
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
    let allowedRoles: string[] = [];

    if (userRole === "client") {
      // Clients can send messages in their project
      canSend = project.user_id === user.id; // Only project owner/client
      allowedRoles = ["client", "admin", "developer"];
    } else if (userRole === "admin") {
      // Admins can send messages in authorized projects
      if (membership?.role === "owner" || membership?.role === "admin") {
        canSend = true;
        allowedRoles = ["admin", "client", "developer"];
      } else {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else if (userRole === "developer") {
      // Developers can send messages in assigned projects
      const isAssigned = project.assigned_developer_id === user.id;
      if (isAssigned || membership?.role === "admin") {
        canSend = true;
        allowedRoles = ["developer", "admin", "client"];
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
    } catch (e) {
      // Non-critical - continue
    }

    return NextResponse.json({ success: true, message: data });
  } catch (error) {
    return dbError("messages/post", error as { message?: string; code?: string });
  }
}