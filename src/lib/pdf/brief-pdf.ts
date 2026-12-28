import PDFDocument from "pdfkit";
import { APPROVAL_STATUS_META, AUDIT_STATUS_META, REQUIREMENT_STATUS_META } from "@/lib/status";
import type { Brief, BriefAudit, BriefRequirement } from "@/types";

const INK = "#171629";
const MUTED = "#5d5b73";
const ACCENT = "#5b3fd6";
const RULE = "#dcdae8";
const AUDIT_COLOR: Record<Brief["auditStatus"], string> = {
  pass: "#17713f",
  needs_review: "#8a5300",
  blocked: "#a81d3a",
};
const MARGIN = 54;

/** The built-in PDF fonts have no rupee sign or arrows, so write them out. */
export function pdfText(value: string): string {
  return value.replace(/₹\s*/g, "INR ").replace(/→/g, "to").replace(/[\u200b\u2060\ufeff]/g, "");
}

/** What the brief audit found, in plain sentences. */
export function auditFindings(audit: BriefAudit): string[] {
  const count = (n: number, one: string, many: string) => (n > 0 ? [`${n} ${n === 1 ? one : many}`] : []);
  // The model and the rule checks can both report the same section.
  const missing = [...new Map(audit.missingSections.map((name) => [name.trim().toLowerCase(), name.trim()])).values()];
  return [
    ...count(audit.unresolvedHighPriorityQuestions, "high-priority question is open", "high-priority questions are open"),
    ...count(audit.unresolvedQuestions, "question has no accepted answer", "questions have no accepted answer"),
    ...count(audit.pendingApprovals, "requirement is waiting for approval", "requirements are waiting for approval"),
    ...count(audit.unapprovedAssumptions, "assumption is not approved", "assumptions are not approved"),
    ...count(audit.unsupportedClaims.length, "statement has no source evidence", "statements have no source evidence"),
    ...(missing.length ? [`Missing information: ${missing.join(", ")}`] : []),
  ];
}

export function renderBriefPdf(title: string, brief: Brief, people = ""): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    info: { Title: `${title} - project brief v${brief.version}`, Author: "Briefly AI" },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const width = doc.page.width - MARGIN * 2;
  const bottom = doc.page.height - MARGIN;
  const content = brief.content;
  let number = 0;

  const room = (height: number) => {
    if (doc.y + height > bottom) doc.addPage();
  };
  const body = (value: string, color = INK) =>
    doc.font("Helvetica").fontSize(10).fillColor(color).text(pdfText(value), MARGIN, doc.y, { width, lineGap: 2 });
  const section = (heading: string) => {
    room(70);
    number += 1;
    doc.moveDown(1.1);
    doc.font("Helvetica-Bold").fontSize(12.5).fillColor(INK).text(`${number}. ${heading}`, MARGIN, doc.y, { width });
    doc.moveDown(0.35);
  };
  const bullets = (items: string[] | undefined, empty = "Nothing recorded.") => {
    if (!items?.length) {
      body(empty, MUTED);
      return;
    }
    for (const item of items) {
      const line = pdfText(item);
      doc.font("Helvetica").fontSize(10);
      room(doc.heightOfString(line, { width: width - 14, lineGap: 2 }) + 4);
      const y = doc.y;
      doc.circle(MARGIN + 3, y + 5, 1.6).fill(ACCENT);
      doc.fillColor(INK).text(line, MARGIN + 14, y, { width: width - 14, lineGap: 2 });
      doc.moveDown(0.2);
    }
  };
  const requirements = (items: BriefRequirement[]) => {
    if (!items.length) {
      body("Nothing recorded.", MUTED);
      return;
    }
    for (const item of items) {
      const description = pdfText(item.description);
      const evidence = item.evidence ? pdfText(`Client's words: "${item.evidence}"`) : "No source quote.";
      doc.font("Helvetica").fontSize(10);
      room(30 + doc.heightOfString(description, { width }) + doc.heightOfString(evidence, { width }));
      doc.font("Helvetica-Bold").fillColor(ACCENT).text(item.code, MARGIN, doc.y, { continued: true });
      doc.fillColor(INK).text(`   ${pdfText(item.title)}`);
      body(description);
      doc.font("Helvetica-Oblique").fontSize(9).fillColor(MUTED).text(evidence, MARGIN, doc.y, { width });
      doc.moveDown(0.6);
    }
  };

  // Title and audit verdict
  doc.font("Helvetica-Bold").fontSize(9).fillColor(ACCENT).text("BRIEFLY AI   PROJECT BRIEF", { characterSpacing: 0.8 });
  doc.moveDown(0.6);
  doc.fontSize(23).fillColor(INK).text(pdfText(title), { width });
  doc.moveDown(0.3);
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(brief.createdAt));
  body(`Version ${brief.version}, generated ${date}`, MUTED);
  if (people) body(people, MUTED);
  doc.moveDown(1);

  const verdict = AUDIT_STATUS_META[brief.auditStatus].label;
  const color = AUDIT_COLOR[brief.auditStatus];
  const findings = auditFindings(brief.audit);
  const detail = pdfText(findings.length ? `${findings.join(". ")}.` : "The audit found no open items.");
  doc.font("Helvetica").fontSize(10);
  const boxTop = doc.y;
  const boxHeight = doc.heightOfString(detail, { width: width - 32, lineGap: 2 }) + 42;
  doc.rect(MARGIN, boxTop, width, boxHeight).lineWidth(1).stroke(RULE);
  doc.font("Helvetica-Bold").fontSize(11).fillColor(color).text(`Audit verdict: ${verdict}`, MARGIN + 16, boxTop + 12);
  doc.font("Helvetica").fontSize(10).fillColor(INK).text(detail, MARGIN + 16, boxTop + 28, { width: width - 32, lineGap: 2 });
  doc.y = boxTop + boxHeight;

  section("Project overview");
  body(content.executiveSummary || "Nothing recorded.");
  section("Business objective");
  body(content.businessObjective || "Nothing recorded.");
  section("Problem statement");
  body(content.problemStatement || "Nothing recorded.");
  section("Target users");
  bullets(content.targetUsers);
  section("Scope");
  bullets(content.scope);
  section("Out of scope");
  bullets(content.outOfScope);
  section("Functional requirements");
  requirements(content.functionalRequirements ?? []);
  section("Non-functional requirements");
  requirements(content.nonFunctionalRequirements ?? []);
  section("Technical constraints");
  bullets(content.technicalConstraints);
  section("Dependencies");
  bullets(content.dependencies);
  section("Acceptance criteria");
  bullets(content.acceptanceCriteria, "Not agreed yet.");
  section("Risks and gaps");
  bullets(
    content.risks?.map(
      (risk) =>
        `${risk.title} (${risk.severity}, ${risk.status}). ${risk.description}${risk.mitigation ? ` Suggested: ${risk.mitigation}` : ""}`,
    ),
  );
  section("Assumptions");
  bullets(
    content.assumptions?.map((item) => `${item.code}: ${item.text} (${item.approved ? "approved" : "not approved"})`),
    "No assumptions remain in the active scope.",
  );
  section("Unresolved questions");
  bullets(
    content.unresolvedQuestions?.map((item) => `${item.question} (${item.priority} priority, ${item.status})`),
    "Every question has an accepted answer.",
  );

  if (content.traceability?.length) {
    section("Traceability");
    body("Classification says how well the client's words support a requirement. Approval is a separate human decision.", MUTED);
    doc.moveDown(0.5);
    const columns = [48, 150, 76, 66, width - 340];
    const row = (cells: string[], header = false) => {
      doc.font(header ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);
      const texts = cells.map(pdfText);
      const height = Math.max(...texts.map((cell, i) => doc.heightOfString(cell, { width: columns[i] - 8 }))) + 9;
      room(height);
      const y = doc.y;
      let x = MARGIN;
      texts.forEach((cell, i) => {
        doc.fillColor(header ? MUTED : INK).text(cell, x, y + 4, { width: columns[i] - 8 });
        x += columns[i];
      });
      doc.moveTo(MARGIN, y + height).lineTo(MARGIN + width, y + height).lineWidth(0.5).stroke(RULE);
      doc.y = y + height;
    };
    row(["ID", "Requirement", "Classification", "Approval", "Source evidence"], true);
    for (const item of content.traceability) {
      row([
        item.code,
        item.title,
        REQUIREMENT_STATUS_META[item.classification].label,
        APPROVAL_STATUS_META[item.approval].label,
        item.evidence || "None",
      ]);
    }
  }

  const pages = doc.bufferedPageRange();
  for (let page = 0; page < pages.count; page += 1) {
    doc.switchToPage(page);
    // Text below the bottom margin would otherwise start a new page.
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(8).fillColor(MUTED);
    doc.text(pdfText(`${title}, brief v${brief.version}`), MARGIN, doc.page.height - 34, { width: width - 90, height: 10, ellipsis: true });
    doc.text(`Page ${page + 1} of ${pages.count}`, MARGIN + width - 80, doc.page.height - 34, { width: 80, align: "right" });
  }
  doc.end();
  return done;
}
