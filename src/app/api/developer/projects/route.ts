import { NextResponse } from "next/server";
import { ApiError, dbError, requireTeam, route } from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadProfileNames, loadProjectsByIds } from "@/lib/server/project-repo";

export const GET = route(async () => {
  const ctx = await requireTeam();
  if (ctx.isAnonymous || (ctx.profile.role !== "developer" && ctx.profile.role !== "admin")) {
    throw new ApiError(401, "UNAUTHENTICATED", "Sign in with a developer account to view assigned projects.");
  }

  const admin = createSupabaseAdminClient();
  const { data: rows, error } = await admin
    .from("projects")
    .select("id, user_id, assigned_developer_id, assigned_at, submitted_at, submitted_brief_version")
    .eq("assigned_developer_id", ctx.user.id)
    .order("assigned_at", { ascending: false, nullsFirst: false });

  if (error) dbError("developer.projects.list", error);

  const ids = (rows ?? []).map((r: { id: string }) => r.id);
  const profileIds = Array.from(
    new Set(
      (rows ?? []).flatMap((r: { user_id: string; assigned_developer_id: string | null }) =>
        [r.user_id, r.assigned_developer_id].filter((v): v is string => Boolean(v)),
      ),
    ),
  );
  const names = await loadProfileNames(admin, profileIds);
  const projects = await loadProjectsByIds(admin, ids, names);

  // Attach client contact info (name/email) for assigned developer handover.
  const ownerIds = Array.from(new Set((rows ?? []).map((r: { user_id: string }) => r.user_id)));
  const ownerMap = new Map<string, { name: string; email: string }>();
  if (ownerIds.length > 0) {
    const { data: owners } = await admin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", ownerIds);
    for (const o of owners ?? []) {
      ownerMap.set(o.id, {
        name: o.full_name || "Guest Client",
        email: o.email || "",
      });
    }
  }

  const byId = new Map(
    (rows ?? []).map((r: { id: string; user_id: string; assigned_at: string | null; submitted_at: string | null; submitted_brief_version: number | null }) => [r.id, r]),
  );

  const enriched = projects.map((project) => {
    const meta = byId.get(project.id);
    const client = meta ? ownerMap.get(meta.user_id) : undefined;
    return {
      ...project,
      assignedAt: meta?.assigned_at ?? project.assignedAt ?? null,
      submittedAt: meta?.submitted_at ?? project.submittedAt ?? null,
      submittedBriefVersion: meta?.submitted_brief_version ?? project.submittedBriefVersion ?? null,
      clientName: client?.name ?? "Guest Client",
      clientEmail: client?.email ?? "",
    };
  });

  return NextResponse.json({
    success: true,
    data: {
      developer: {
        id: ctx.user.id,
        name: ctx.profile.full_name,
        email: ctx.profile.email,
        role: ctx.profile.role,
      },
      projects: enriched,
    },
    error: null,
  });
});
