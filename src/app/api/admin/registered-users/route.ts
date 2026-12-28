import { NextResponse } from "next/server";
import { route, requireUser, requireAdmin, dbError, shouldMaskContacts } from "@/lib/server/api";

export const GET = route(async (request: Request) => {
  const ctx = await requireUser();
  await requireAdmin(ctx);

  const url = new URL(request.url);
  const search = (url.searchParams.get("search") ?? "").replace(/[%,()*\\"]/g, " ").trim().toLowerCase();
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const pageSize = Math.min(50, Math.max(10, Number(url.searchParams.get("pageSize") ?? "20")));

  // Fetch all profiles with role = 'client' (registered users)
  let query = ctx.supabase
    .from("profiles")
    .select("id, full_name, email, phone, company, role, created_at", { count: "exact" })
    .eq("role", "client")
    .order("created_at", { ascending: false });

  if (search) {
    // Searching by email would let a visitor confirm an address that is hidden from them.
    query = shouldMaskContacts()
      ? query.ilike("full_name", `%${search}%`)
      : query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  const { data: profiles, error, count } = await query;
  if (error) dbError("admin.registered-users.list", error);

  const users = (profiles ?? []).map((p) => ({
    id: p.id,
    fullName: p.full_name ?? "",
    email: p.email ?? "",
    company: p.company ?? "",
    phone: p.phone ?? "",
    role: p.role,
    createdAt: p.created_at,
  }));

  return NextResponse.json({
    success: true,
    data: {
      users,
      total: count ?? 0,
      page,
      pageSize,
      totalPages: Math.ceil((count ?? 0) / pageSize),
    },
    error: null,
  });
});