import { NextResponse } from "next/server";
import { dbError } from "@/lib/server/api";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

const markReadSchema = z.object({
  messageIds: z.array(z.string().uuid()).min(1).max(200),
});

// POST: mark project messages as read for the signed-in user
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const validation = markReadSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json({ error: "Invalid message ids." }, { status: 400 });
    }

    const now = new Date().toISOString();
    const uniqueIds = Array.from(new Set(validation.data.messageIds));
    const rows = uniqueIds.map((messageId) => ({
      project_id: id,
      user_id: user.id,
      message_id: messageId,
      read_at: now,
    }));

    const { error } = await supabase
      .from("message_read_state")
      .upsert(rows, { onConflict: "project_id,user_id,message_id" });

    if (error) throw error;

    return NextResponse.json({ success: true, data: { marked: rows.length } });
  } catch (error) {
    return dbError("messages/read", error as { message?: string; code?: string });
  }
}
