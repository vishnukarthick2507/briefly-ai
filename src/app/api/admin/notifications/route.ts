import { NextResponse } from "next/server";
import { dbError } from "@/lib/server/api";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

// Schema for marking notifications as read
const markReadSchema = z.object({
  notificationId: z.string(),
});

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    // Get profile to determine role
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("id", user.id)
      .single();

    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    // Users can only retrieve their own notifications
    // Admins can also see notifications for projects they manage (via RLS)
    const query = supabase
      .from("notifications")
      .select("*")
      .eq("recipient_id", user.id);

    // Order by most recent first
    const { data: notifications, error } = await query
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    return NextResponse.json({ success: true, data: notifications ?? [], error: null });
  } catch (error) {
    return dbError("notifications/get", error as { message?: string; code?: string });
  }
}

export async function POST(
  request: Request
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const body = await request.json();
    const validation = markReadSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json({ error: validation.error.issues[0].message }, { status: 400 });
    }

    const { notificationId } = validation.data;

    // Mark as read - only the recipient can mark their own notifications
    const { error } = await supabase
      .from("notifications")
      .update({ read: true })
      .eq("id", notificationId)
      .eq("recipient_id", user.id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    return dbError("notifications/mark-read", error as { message?: string; code?: string });
  }
}