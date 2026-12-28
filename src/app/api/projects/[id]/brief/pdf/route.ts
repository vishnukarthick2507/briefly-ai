import { requireProjectAccess, loadProject, loadProfileNames } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireAdmin, requireCustomer, requireUser, ApiError, uuidParam } from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import PDFDocument from "pdfkit";

function safeMapArray<T>(arr: T[] | undefined, mapper: (item: T, index: number) => string): string[] {
  if (!arr || arr.length === 0) return [];
  return arr.map(mapper);
}

function safeText(body: string | string[] | undefined | null): string {
  if (Array.isArray(body)) {
    return body.filter((item): item is string => Boolean(item)).join("\n• ");
  }
  if (body && typeof body === "string") return body;
  return "";
}

function safeSectionTitle(doc: InstanceType<typeof PDFDocument>, title: string) {
  doc.moveDown(0.7);
  doc.fontSize(12).fillColor("#4c1d95").text(title);
  doc.moveTo(doc.x, doc.y + 1).lineTo(doc.page.width - doc.page.margins.right, doc.y + 1).strokeColor("#e2e8f0").lineWidth(0.75).stroke();
  doc.moveDown(0.35);
  doc.fontSize(10).fillColor("#1e293b");
}

function renderList(doc: InstanceType<typeof PDFDocument>, items: string[]) {
  if (items.length === 0) {
    doc.fontSize(10).fillColor("#64748b").text("None specified.");
    return;
  }
  items.forEach((line) => {
    doc.fontSize(10).fillColor("#1e293b").text(`• ${line}`, { indent: 8 });
  });
}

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

  const { data: ownerProfile } = await dataClient
    .from("profiles")
    .select("full_name, email")
    .eq("id", projectOwner.user_id)
    .maybeSingle();

  const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  // Document header
  doc.fontSize(9).fillColor("#6d28d9").text("BRIEFLY AI · PROJECT REQUIREMENTS BRIEF", { characterSpacing: 1.2 });
  doc.moveDown(0.3);
  doc.fontSize(22).fillColor("#0f172a").text(project.title, { align: "left" });
  doc.moveDown(0.3);
  doc.fontSize(9.5).fillColor("#475569").text(
    `Brief v${brief.version} · Status: ${project.status.replace(/_/g, " ")} · Generated ${new Date(brief.createdAt).toUTCString()}`,
  );
  if (ownerProfile || project.assignedDeveloperName) {
    const clientLine = ownerProfile?.full_name || ownerProfile?.email
      ? `Client: ${ownerProfile.full_name || "Guest Client"}${ownerProfile.email ? ` (${ownerProfile.email})` : ""}`
      : null;
    const devLine = project.assignedDeveloperName ? `Assigned Team: ${project.assignedDeveloperName}` : null;
    const metaLine = [clientLine, devLine].filter(Boolean).join(" · ");
    if (metaLine) {
      doc.moveDown(0.15);
      doc.fontSize(9.5).fillColor("#475569").text(metaLine);
    }
  }
  doc.moveDown(0.5);

  const c = brief.content;

  safeSectionTitle(doc, "Executive Summary");
  doc.text(c.executiveSummary || project.description || "No executive summary provided.");

  if (project.description && project.description !== c.executiveSummary) {
    safeSectionTitle(doc, "Project Description");
    doc.text(project.description);
  }

  if (project.initialIdea) {
    safeSectionTitle(doc, "Initial Idea & Context");
    doc.text(project.initialIdea);
  }

  const projectDetails: string[] = [];
  if (project.industry) projectDetails.push(`Industry: ${project.industry}`);
  if (project.businessDomain) projectDetails.push(`Business domain: ${project.businessDomain}`);
  if (project.targetAudience) projectDetails.push(`Target audience: ${project.targetAudience}`);
  if (project.expectedOutcome) projectDetails.push(`Expected outcome: ${project.expectedOutcome}`);
  if (project.budget) projectDetails.push(`Budget: ${project.budget}`);
  if (project.timeline) projectDetails.push(`Timeline: ${project.timeline}`);
  if (project.constraints) projectDetails.push(`Constraints: ${project.constraints}`);
  if (projectDetails.length > 0) {
    safeSectionTitle(doc, "Project Metadata");
    renderList(doc, projectDetails);
  }

  safeSectionTitle(doc, "Business Objective");
  doc.text(safeText(c.businessObjective) || "Not specified.");

  safeSectionTitle(doc, "Problem Statement");
  doc.text(safeText(c.problemStatement) || "Not specified.");

  safeSectionTitle(doc, "Target Users");
  doc.text(Array.isArray(c.targetUsers) ? c.targetUsers.join(", ") : c.targetUsers || "Not specified.");

  safeSectionTitle(doc, "Scope");
  renderList(doc, Array.isArray(c.scope) ? c.scope : c.scope ? [c.scope] : []);

  safeSectionTitle(doc, "Out of Scope");
  renderList(doc, Array.isArray(c.outOfScope) ? c.outOfScope : c.outOfScope ? [c.outOfScope] : []);

  safeSectionTitle(doc, "Functional Requirements");
  renderList(
    doc,
    safeMapArray(c.functionalRequirements, (r) => `${r.code} · ${r.title}: ${r.description}`),
  );

  safeSectionTitle(doc, "Non-Functional Requirements");
  renderList(
    doc,
    safeMapArray(c.nonFunctionalRequirements, (r) => `${r.code} · ${r.title}: ${r.description}`),
  );

  safeSectionTitle(doc, "Technical Constraints");
  doc.text(safeText(c.technicalConstraints) || "Not specified.");

  safeSectionTitle(doc, "Dependencies");
  renderList(doc, Array.isArray(c.dependencies) ? c.dependencies : c.dependencies ? [c.dependencies] : []);

  safeSectionTitle(doc, "Acceptance Criteria");
  renderList(
    doc,
    Array.isArray(c.acceptanceCriteria)
      ? c.acceptanceCriteria
      : c.acceptanceCriteria
        ? [c.acceptanceCriteria]
        : [],
  );

  safeSectionTitle(doc, "Risks");
  renderList(
    doc,
    safeMapArray(c.risks, (r) => `${r.title} (${r.severity}): ${r.description || "No description"}`),
  );

  safeSectionTitle(doc, "Assumptions");
  renderList(
    doc,
    safeMapArray(c.assumptions, (a) => `${a.code}: ${a.text || "No text"}`),
  );

  safeSectionTitle(doc, "Unresolved Questions");
  renderList(
    doc,
    safeMapArray(c.unresolvedQuestions, (q) => q.question || "Unresolved question"),
  );

  if (c.traceability && c.traceability.length > 0) {
    safeSectionTitle(doc, "Requirements Traceability");
    renderList(
      doc,
      safeMapArray(c.traceability, (t) => `${t.code} · ${t.title} · ${t.classification} · ${t.approval}`),
    );
  }

  // Page numbers footer
  const pageCount = doc.bufferedPageRange().count;
  for (let i = 0; i < pageCount; i += 1) {
    doc.switchToPage(i);
    doc
      .fontSize(8)
      .fillColor("#94a3b8")
      .text(
        `Briefly AI · ${project.title} · Page ${i + 1} of ${pageCount}`,
        50,
        doc.page.height - 32,
        { align: "center", width: doc.page.width - 100 },
      );
  }

  doc.end();
  const buffer = await done;

  const safeFileName =
    project.title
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
