import { loadAdminSummaries } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireUser } from "@/lib/server/api";

export const GET = route(async () => {
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }
  const summaries = await loadAdminSummaries(ctx.supabase, ctx.profile);
  return NextResponse.json({ success: true, data: summaries, error: null });
});