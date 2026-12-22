import { loadAdminSummaries } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireUser } from "@/lib/server/api";

export const GET = route(async (request: Request) => {
  const ctx = await requireUser();
  if (ctx.profile.role !== "developer" && ctx.profile.role !== "admin") {
    return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "You do not have permission to do that." } }, { status: 403 });
  }
  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status");
  const summaries = await loadAdminSummaries(ctx.supabase, ctx.profile);
  const filtered = statusFilter
    ? summaries.filter((p) => p.status === statusFilter)
    : summaries;
  return NextResponse.json({ success: true, data: filtered, error: null });
});