import { loadAdminDetail } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireUser } from "@/lib/server/api";

export const GET = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }
  const detail = await loadAdminDetail(ctx.supabase, id);
  if (!detail) {
    return NextResponse.json({ success: false, data: null, error: { code: "NOT_FOUND", message: "Project not found." } }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: detail, error: null });
});