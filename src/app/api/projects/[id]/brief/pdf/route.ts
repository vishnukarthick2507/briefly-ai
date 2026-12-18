import { requireProjectAccess, loadProject, loadProfileNames } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, requireUser } from "@/lib/server/api";
import PDFDocument from "pdfkit";

export const GET = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);

  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) throw new Error("Project not found");

  const brief = project.briefs[0];
  if (!brief) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "NOT_FOUND", message: "No brief has been generated yet." } },
      { status: 404 },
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
  const section = (title: string, body?: string | string[]) => {
    doc.moveDown(0.5);
    doc.fontSize(13).fillColor("#000").text(title, { underline: true });
    doc.moveDown(0.3);
    doc.fontSize(10).fillColor("#222");
    if (Array.isArray(body)) {
      body.forEach((item) => doc.text(`• ${item}`));
    } else if (body) {
      doc.text(body);
    }
  };

  section("Executive summary", c.executiveSummary);
  section("Business objective", c.businessObjective);
  section("Problem statement", c.problemStatement);
  section("Target users", c.targetUsers);
  section("Scope", c.scope);
  section("Out of scope", c.outOfScope);
  section("Functional requirements", c.functionalRequirements.map((r) => `${r.code} · ${r.title}: ${r.description}`));
  section("Non-functional requirements", c.nonFunctionalRequirements.map((r) => `${r.code} · ${r.title}: ${r.description}`));
  section("Technical constraints", c.technicalConstraints);
  section("Dependencies", c.dependencies);
  section("Acceptance criteria", c.acceptanceCriteria);
  section("Risks", c.risks.map((r) => `${r.title} (${r.severity}): ${r.description}`));
  section("Assumptions", c.assumptions.map((a) => `${a.code}: ${a.text}`));
  section("Unresolved questions", c.unresolvedQuestions.map((q) => q.question));
  if (c.traceability?.length) {
    section("Traceability", c.traceability.map((t) => `${t.code} · ${t.title} · ${t.classification} · ${t.approval}`));
  }

  doc.end();
  const buffer = await done;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="brief-${id}-v${brief.version}.pdf"`,
    },
  });
});