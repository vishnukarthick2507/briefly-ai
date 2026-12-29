import { requireProjectAccess, loadProject, loadProfileNames } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireAdmin, requireCustomer, requireUser, ApiError, uuidParam, shouldMaskContacts } from "@/lib/server/api";
import { maskContactDetails } from "@/lib/server/privacy";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { renderBriefPdf } from "@/lib/pdf/brief-pdf";

export const GET = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  uuidParam(id, "project ID");

  const url = new URL(request.url);
  const adminView = url.searchParams.get("admin") === "1";
  const wantDownload = url.searchParams.get("download") === "1";
  const wantInline = url.searchParams.get("inline") === "1" || (adminView && !wantDownload);

  const ctx = adminView ? await requireUser() : await requireCustomer();
  if (adminView) requireAdmin(ctx);

  let dataClient = ctx.supabase;

  if (adminView) {
    // Admin access is authorized via requireAdmin above (service client).
    dataClient = ctx.supabase;
  } else if (!ctx.isAnonymous && ctx.profile.role === "developer") {
    // Assigned developers may read the PDF for projects explicitly assigned to them.
    // Use the server-only admin client AFTER verifying the session role and assignment.
    const adminClient = createSupabaseAdminClient();
    const { data: projectRow, error: projErr } = await adminClient
      .from("projects")
      .select("id, assigned_developer_id")
      .eq("id", id)
      .maybeSingle();
    if (projErr || !projectRow) throw new ApiError(404, "NOT_FOUND", "Project not found.");
    if (projectRow.assigned_developer_id !== ctx.user.id) {
      throw new ApiError(403, "FORBIDDEN", "This project is not assigned to your developer team.");
    }
    dataClient = adminClient;
  } else {
    const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
    if (!access.isAdmin && access.projectRole !== "owner") {
      throw new ApiError(403, "FORBIDDEN", "You do not have permission to access this PDF.");
    }
  }

  const { data: projectOwner, error: ownerError } = await dataClient
    .from("projects")
    .select("user_id, assigned_developer_id, assigned_at")
    .eq("id", id)
    .maybeSingle();
  if (ownerError || !projectOwner) throw new ApiError(404, "NOT_FOUND", "Project not found.");

  const names = await loadProfileNames(dataClient, [projectOwner.user_id, projectOwner.assigned_developer_id]);
  const project = await loadProject(dataClient, id, names);
  if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found.");

  const brief = project.briefs[0];
  if (!brief) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "NOT_FOUND", message: "No brief has been generated yet." } },
      { status: 404 },
    );
  }

  const people = [
    project.ownerName ? `Client: ${project.ownerName.includes("@") ? "Client" : project.ownerName}` : null,
    project.assignedDeveloperName ? `Team: ${project.assignedDeveloperName}` : null,
  ].filter(Boolean);
  const full = { title: project.title, brief, people: people.join("  |  ") };
  // JSON replies are masked in one place. The PDF is not JSON, so mask it here.
  const shown = shouldMaskContacts() ? (maskContactDetails(full) as typeof full) : full;
  const buffer = await renderBriefPdf(shown.title, shown.brief, shown.people);

  const safeFileName =
    shown.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || id;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${wantInline ? "inline" : "attachment"}; filename="brief-${safeFileName}-v${brief.version}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
});
