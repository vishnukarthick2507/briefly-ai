import { loadAdminSummaries } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireAdmin, requireUser } from "@/lib/server/api";

export const GET = route(async (request: Request) => {
  const ctx = await requireUser();
  requireAdmin(ctx);
  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status");
  const summaries = await loadAdminSummaries(ctx.supabase, ctx.profile);
  const filtered = statusFilter
    ? summaries.filter((p) => p.status === statusFilter)
    : summaries;
  return NextResponse.json({ success: true, data: filtered, error: null });
});