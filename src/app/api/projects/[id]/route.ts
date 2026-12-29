import { assertCanEdit, requireProjectAccess, loadProject, loadProfileNames } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireCustomer, dbError, ApiError, uuidParam } from "@/lib/server/api";
import { updateProjectSchema } from "@/lib/workflow/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const GET = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  uuidParam(id, "project ID");
  const ctx = await requireCustomer();

  if (!ctx.isAnonymous && ctx.profile.role === "developer") {
    const adminClient = createSupabaseAdminClient();
    const { data: row } = await adminClient
      .from("projects")
      .select("user_id, assigned_developer_id")
      .eq("id", id)
      .maybeSingle();
    if (!row) {
      return NextResponse.json({ success: false, data: null, error: { code: "NOT_FOUND", message: "Project not found." } }, { status: 404 });
    }
    if (row.assigned_developer_id !== ctx.user.id) {
      return NextResponse.json({ success: false, data: null, error: { code: "FORBIDDEN", message: "This project is not assigned to your developer team." } }, { status: 403 });
    }
    const names = await loadProfileNames(adminClient, [row.user_id, row.assigned_developer_id]);
    const project = await loadProject(adminClient, id, names);
    if (!project) {
      return NextResponse.json({ success: false, data: null, error: { code: "NOT_FOUND", message: "Project not found." } }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: project, error: null });
  }

  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  const names = await loadProfileNames(ctx.supabase, [
    access.row.user_id,
    access.row.assigned_developer_id,
  ]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) {
    return NextResponse.json({ success: false, data: null, error: { code: "NOT_FOUND", message: "Project not found." } }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: project, error: null });
});

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireCustomer();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  // Only editors/owners can edit.
  const { assertCanEdit } = await import("@/lib/server/project-repo");
  assertCanEdit(access);

  // Read raw body first so we can reject forbidden admin-only fields that
  // Zod would otherwise strip silently.
  const rawText = await request.text();
  let rawJson: unknown = {};
  try {
    rawJson = JSON.parse(rawText);
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "The request body must be valid JSON.");
  }

  const forbiddenFields = ["status", "assigned_developer_id", "user_id"];
  const providedForbidden =
    typeof rawJson === "object" && rawJson !== null
      ? Object.keys(rawJson).filter((key) => forbiddenFields.includes(key))
      : [];
  if (providedForbidden.length > 0) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "FORBIDDEN", message: "Admin-only fields cannot be set via this endpoint." } },
      { status: 403 },
    );
  }

  const parsed = updateProjectSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Please check the submitted input.",
      parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  const body = parsed.data;
  const update: Record<string, unknown> = {};
  if (body.title !== undefined) update.title = body.title;
  if (body.description !== undefined) update.description = body.description;
  if (body.businessDomain !== undefined) update.business_domain = body.businessDomain;
  if (body.targetAudience !== undefined) update.target_audience = body.targetAudience;
  if (body.expectedOutcome !== undefined) update.expected_outcome = body.expectedOutcome;
  if (body.budget !== undefined) update.budget = body.budget;
  if (body.timeline !== undefined) update.timeline = body.timeline;
  if (body.constraints !== undefined) update.constraints = body.constraints;

  if (Object.keys(update).length > 0) {
    const { error } = await ctx.supabase.from("projects").update(update).eq("id", id);
    if (error) dbError("projects.update", error);
  }

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({ success: true, data: project, error: null });
});

export const DELETE = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireCustomer();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);
  if (access.projectRole !== "owner") {
    return NextResponse.json(
      { success: false, data: null, error: { code: "FORBIDDEN", message: "Only the project owner can delete this project." } },
      { status: 403 },
    );
  }
  // RLS only allows deleting projects in editable states for their owner.
  const { data: deleted, error } = await ctx.supabase
    .from("projects")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) dbError("projects.delete", error);
  if (!deleted || deleted.length === 0) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "CONFLICT", message: "This project can no longer be deleted in its current state." } },
      { status: 409 },
    );
  }
  return NextResponse.json({ success: true, data: { id, deleted: true }, error: null });
});