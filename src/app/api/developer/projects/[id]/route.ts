import { NextResponse } from "next/server";
import { ApiError, requireUser, route, uuidParam } from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadAdminDetail } from "@/lib/server/project-repo";

export const GET = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  uuidParam(id, "project ID");

  const ctx = await requireUser();
  if (ctx.isAnonymous || (ctx.profile.role !== "developer" && ctx.profile.role !== "admin")) {
    throw new ApiError(401, "UNAUTHENTICATED", "Sign in with a developer account to view this project.");
  }

  const admin = createSupabaseAdminClient();
  const { data: projectRow, error } = await admin
    .from("projects")
    .select("id, assigned_developer_id")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new ApiError(500, "INTERNAL_ERROR", "Could not load project.");
  }
  if (!projectRow) {
    throw new ApiError(404, "NOT_FOUND", "Project not found.");
  }

  // Strict team isolation: a developer may only view projects assigned to their own identity.
  if (ctx.profile.role === "developer" && projectRow.assigned_developer_id !== ctx.user.id) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "This project is not assigned to your developer team.",
    );
  }

  const detail = await loadAdminDetail(admin, id);
  if (!detail) {
    throw new ApiError(404, "NOT_FOUND", "Project not found.");
  }

  return NextResponse.json({
    success: true,
    data: {
      developer: {
        id: ctx.user.id,
        name: ctx.profile.full_name,
        email: ctx.profile.email,
        role: ctx.profile.role,
      },
      detail,
    },
    error: null,
  });
});
