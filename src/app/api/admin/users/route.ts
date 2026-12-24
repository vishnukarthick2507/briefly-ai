import { NextResponse } from "next/server";
import { route, requireUser, requireAdmin, dbError } from "@/lib/server/api";

export const GET = route(async (request: Request) => {
  const ctx = await requireUser();
  await requireAdmin(ctx);
  const role = new URL(request.url).searchParams.get("role");
  let query = ctx.supabase
    .from("profiles")
    .select("id, full_name, email, role, created_at")
    .order("created_at", { ascending: false });
  if (role === "client" || role === "developer" || role === "admin") {
    query = query.eq("role", role);
  }
  const { data, error } = await query;
  if (error) dbError("profiles.list_users", error);
  return NextResponse.json({
    success: true,
    data: (data ?? []).map((row) => ({
      id: row.id,
      name: row.full_name ?? "",
      email: row.email ?? "",
      role: row.role,
      createdAt: row.created_at,
    })),
    error: null,
  });
});
