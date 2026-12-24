import { NextResponse } from "next/server";
import { route, requireUser, requireAdmin, dbError } from "@/lib/server/api";

export const GET = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  await requireAdmin(ctx);

  // Fetch client profile
  const { data: profile, error: profileError } = await ctx.supabase
    .from("profiles")
    .select("id, full_name, email, phone, company, role, created_at, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (profileError) dbError("admin.client.get", profileError);
  if (!profile) {
    return NextResponse.json({ success: false, data: null, error: { message: "Client not found." } }, { status: 404 });
  }

  // Fetch projects for this client
  const { data: projects, error: projectsError } = await ctx.supabase
    .from("projects")
    .select("id, title, description, status, created_at, updated_at, assigned_developer_id")
    .eq("user_id", id)
    .order("created_at", { ascending: false });
  if (projectsError) dbError("admin.client.projects", projectsError);

  return NextResponse.json({
    success: true,
    data: {
      client: {
        id: profile.id,
        fullName: profile.full_name ?? "",
        email: profile.email ?? "",
        phone: profile.phone ?? "",
        company: profile.company ?? "",
        role: profile.role,
        createdAt: profile.created_at,
        updatedAt: profile.updated_at,
      },
      projects: (projects ?? []).map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        status: p.status,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
        assignedDeveloperId: p.assigned_developer_id,
      })),
    },
    error: null,
  });
});
