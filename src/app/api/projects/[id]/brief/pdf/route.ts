import { requireProjectAccess, loadProject, loadProfileNames } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireAdmin, requireCustomer, requireUser, ApiError } from "@/lib/server/api";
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

function safeSectionTitle(
  doc: InstanceType<typeof PDFDocument>,
  title: string
) {
  doc.moveDown(0.5);
  doc.fontSize(13).fillColor("#000").text(title, { underline: true });
  doc.moveDown(0.3);
  doc.fontSize(10).fillColor("#222");
}

export const GET = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const adminView = new URL(_request.url).searchParams.get("admin") === "1";
  const ctx = adminView ? await requireUser() : await requireCustomer();
  if (adminView) requireAdmin(ctx);
  const { data: accessProject, error: accessProjectError } = await ctx.supabase
    .from("projects").select("user_id, assigned_developer_id").eq("id", id).maybeSingle();
  if (accessProjectError || !accessProject) throw new ApiError(404, "NOT_FOUND", "Project not found.");
  if (adminView) {
    // Admin review access is validated by requireAdmin above.
  } else if (ctx.profile.role === "developer") {
    if (accessProject.assigned_developer_id !== ctx.user.id) {
      throw new ApiError(403, "FORBIDDEN", "This project is not assigned to your developer account.");
    }
  } else {
    const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
    if (!access.isAdmin && access.projectRole !== "owner") {
      throw new ApiError(403, "FORBIDDEN", "You do not have permission to download this PDF.");
    }
  }

  const { data: projectOwner, error: ownerError } = await ctx.supabase.from("projects").select("user_id, assigned_developer_id").eq("id", id).maybeSingle();
  if (ownerError || !projectOwner) throw new ApiError(404, "NOT_FOUND", "Project not found.");
  const names = await loadProfileNames(ctx.supabase, [projectOwner.user_id, projectOwner.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) throw new Error("Project not found");

  const brief = project.briefs[0];
  if (!brief) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "NOT_FOUND", message: "No brief has been generated yet." } },
      { status: 404 }
    );
  }

  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.fontSize(20).text(project.title, { align: "left" });
  doc.moveDown(0.5);
  doc.fontSize(10).fillColor("#555").text(`Brief version ${brief.version} · Generated ${new Date(brief.createdAt).toUTCString()}`);
  doc.moveDown(1);

  const c = brief.content;

  // Executive summary - always render
  safeSectionTitle(doc, "Executive summary");
  doc.fontSize(10).fillColor("#222").text(c.executiveSummary || "No executive summary provided");

  // Business objective
  safeSectionTitle(doc, "Business objective");
  doc.fontSize(10).fillColor("#222").text(safeText(c.businessObjective));

  // Problem statement
  safeSectionTitle(doc, "Problem statement");
  doc.fontSize(10).fillColor("#222").text(safeText(c.problemStatement));

  // Target users
  safeSectionTitle(doc, "Target users");
  doc.fontSize(10).fillColor("#222").text(Array.isArray(c.targetUsers) ? c.targetUsers.join(", ") : (c.targetUsers || "Not specified"));

  // Scope
  safeSectionTitle(doc, "Scope");
  doc.fontSize(10).fillColor("#222").text(Array.isArray(c.scope) ? c.scope.join(", ") : (c.scope || "Not specified"));

  // Out of scope
  safeSectionTitle(doc, "Out of scope");
  doc.fontSize(10).fillColor("#222").text(Array.isArray(c.outOfScope) ? c.outOfScope.join(", ") : (c.outOfScope || "Not specified"));

  // Functional requirements
  safeSectionTitle(doc, "Functional requirements");
  const funcReqs = safeMapArray(c.functionalRequirements, (r) => `${r.code} · ${r.title}: ${r.description}`);
  funcReqs.forEach((line) => doc.fontSize(10).fillColor("#222").text("• " + line));

  // Non-functional requirements
  safeSectionTitle(doc, "Non-functional requirements");
  const nonFuncReqs = safeMapArray(c.nonFunctionalRequirements, (r) => `${r.code} · ${r.title}: ${r.description}`);
  nonFuncReqs.forEach((line) => doc.fontSize(10).fillColor("#222").text("• " + line));

  // Technical constraints
  safeSectionTitle(doc, "Technical constraints");
  doc.fontSize(10).fillColor("#222").text(safeText(c.technicalConstraints));

  // Dependencies
  safeSectionTitle(doc, "Dependencies");
  doc.fontSize(10).fillColor("#222").text(Array.isArray(c.dependencies) ? c.dependencies.join(", ") : (c.dependencies || "Not specified"));

  // Acceptance criteria
  safeSectionTitle(doc, "Acceptance criteria");
  doc.fontSize(10).fillColor("#222").text(Array.isArray(c.acceptanceCriteria) ? c.acceptanceCriteria.join(", ") : (c.acceptanceCriteria || "Not specified"));

  // Risks
  safeSectionTitle(doc, "Risks");
  const risks = safeMapArray(c.risks, (r) => `${r.title} (${r.severity}): ${r.description || "No description"}`);
  risks.forEach((line) => doc.fontSize(10).fillColor("#222").text("• " + line));

  // Assumptions
  safeSectionTitle(doc, "Assumptions");
  const assumptions = safeMapArray(c.assumptions, (a) => `${a.code}: ${a.text || "No text"}`);
  assumptions.forEach((line) => doc.fontSize(10).fillColor("#222").text("• " + line));

  // Unresolved questions
  safeSectionTitle(doc, "Unresolved questions");
  const questions = safeMapArray(c.unresolvedQuestions, (q) => q.question || "Unresolved question");
  questions.forEach((line) => doc.fontSize(10).fillColor("#222").text("• " + line));

  // Traceability (optional)
  if (c.traceability && c.traceability.length > 0) {
    safeSectionTitle(doc, "Traceability");
    const traces = safeMapArray(c.traceability, (t) => `${t.code} · ${t.title} · ${t.classification} · ${t.approval}`);
    traces.forEach((line) => doc.fontSize(10).fillColor("#222").text("• " + line));
  }

  doc.end();
  const buffer = await done;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${adminView ? "inline" : "attachment"}; filename="brief-${id}-v${brief.version}.pdf"`,
    },
  });
});
