"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Printer,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { BriefDocument } from "@/components/brief/brief-document";
import { ProjectMissing } from "@/components/projects/project-missing";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useProjects } from "@/lib/providers/project-provider";
import { AUDIT_STATUS_META } from "@/lib/status";
import { formatDateTime, percent } from "@/lib/utils";

const BRIEF_SECTIONS = [
  "Project overview",
  "Business objective",
  "Problem statement",
  "Target users",
  "Project scope",
  "Out-of-scope items",
  "Functional requirements",
  "Non-functional requirements",
  "Technical constraints",
  "Dependencies",
  "Acceptance criteria",
  "Risks & assumptions",
  "Unresolved questions",
];

function auditToastText(audit: {
  pendingApprovals: number;
  unapprovedAssumptions: number;
  unresolvedHighPriorityQuestions: number;
  unresolvedQuestions: number;
}): string {
  const parts: string[] = [];
  if (audit.pendingApprovals > 0) {
    parts.push(`${audit.pendingApprovals} pending approval${audit.pendingApprovals === 1 ? "" : "s"}`);
  }
  if (audit.unapprovedAssumptions > 0) {
    parts.push(
      `${audit.unapprovedAssumptions} unapproved assumption${audit.unapprovedAssumptions === 1 ? "" : "s"}`,
    );
  }
  if (audit.unresolvedQuestions > 0) {
    parts.push(
      `${audit.unresolvedQuestions} unresolved question${audit.unresolvedQuestions === 1 ? "" : "s"}`,
    );
  }
  return parts.length > 0
    ? `Needs review: ${parts.join(", ")}. The draft is saved and flagged.`
    : "Audit passed. Every active requirement is approved and no question is open.";
}

export function BriefView() {
  const params = useParams<{ id: string }>();
  const { projects, ready, generateBrief } = useProjects();
  const { toast } = useToast();
  const [generating, setGenerating] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!ready) return <PageSkeleton />;

  const project = projects.find((item) => item.id === params.id);
  if (!project) return <ProjectMissing />;

  const projectId = project.id;
  const latest = project.briefs[0];
  const base = `/projects/${project.id}`;
  const active = project.requirements.filter(
    (requirement) => requirement.approvalStatus !== "rejected",
  );
  const approved = active.filter(
    (requirement) => requirement.approvalStatus === "approved",
  ).length;
  const openQuestions = project.questions.filter(
    (question) => question.status === "open",
  ).length;
  const pending = active.filter(
    (requirement) => requirement.approvalStatus === "pending",
  ).length;

  async function handleGenerate() {
    setGenerating(true);
    try {
      const updated = await generateBrief(projectId);
      const brief = updated.briefs[0];
      if (brief) {
        toast({
          title: `Project brief v${brief.version} generated`,
          description: auditToastText(brief.audit),
          variant: brief.auditStatus === "pass" ? "success" : "info",
        });
      }
      setConfirmOpen(false);
    } catch (error) {
      toast({
        title: "Brief not generated",
        description:
          error instanceof Error ? error.message : "Please try again in a moment.",
        variant: "error",
      });
    } finally {
      setGenerating(false);
    }
  }

  function handleDownload() {
    toast({
      title: "Opening the print dialog",
      description:
        "Choose “Save as PDF” as the destination to download this brief. The file is created on your device.",
      variant: "info",
    });
    window.print();
  }

  if (!latest) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="relative overflow-hidden rounded-3xl border border-violet-400/20 bg-[#0c0d20] px-5 py-10 text-center sm:px-10 sm:py-14">
          <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-20" />
          <div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[-10rem] size-[28rem] max-w-[120vw] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[100px]"
          />
          <div className="relative mx-auto max-w-2xl">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-violet-400/25 bg-violet-500/10 text-violet-200">
              <FileText className="size-5" aria-hidden />
            </span>
            <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-300/80">
              Project brief
            </p>
            <h2 className="mt-3 text-balance text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
              Turn this project into a shareable brief.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-400">
              Briefly AI will assemble the overview, scope, requirements, constraints, risks,
              assumptions, and open questions into one document — then audit it for gaps
              before you export.
            </p>

            <div className="mx-auto mt-7 grid max-w-xl gap-x-6 gap-y-2.5 text-left sm:grid-cols-2">
              {BRIEF_SECTIONS.map((section) => (
                <span key={section} className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="size-3.5 shrink-0 text-emerald-300/90" aria-hidden />
                  {section}
                </span>
              ))}
            </div>

            <div className="mx-auto mt-8 grid max-w-xl grid-cols-3 gap-3">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5">
                <p className="text-[10.5px] text-slate-500">Active requirements</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {approved}
                  <span className="text-sm font-normal text-slate-500"> / {active.length}</span>
                </p>
                <p className="text-[10px] text-slate-600">approved</p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5">
                <p className="text-[10.5px] text-slate-500">Pending review</p>
                <p className="mt-1 text-lg font-semibold text-white">{pending}</p>
                <p className="text-[10px] text-slate-600">requirements</p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5">
                <p className="text-[10.5px] text-slate-500">Open questions</p>
                <p className="mt-1 text-lg font-semibold text-white">{openQuestions}</p>
                <p className="text-[10px] text-slate-600">still unresolved</p>
              </div>
            </div>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                loading={generating}
                disabled={generating}
                onClick={() => {
                  void handleGenerate();
                }}
                leftIcon={generating ? undefined : <Sparkles className="size-4" aria-hidden />}
              >
                {generating ? "Generating and auditing…" : "Generate project brief"}
              </Button>
              <Link
                href={`${base}/review`}
                className={buttonStyles("secondary", "lg", "justify-center")}
              >
                Review requirements first
              </Link>
            </div>

            <p className="mx-auto mt-5 flex max-w-xl items-start justify-center gap-2 text-left text-[11px] leading-5 text-slate-500">
              <Info className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
              You can generate a draft at any time. Open items are listed in the document and
              the audit marks it as needing review or blocked. Generating never marks the
              brief as approved.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const auditMeta = AUDIT_STATUS_META[latest.auditStatus];

  return (
    <div className="space-y-5">
      <div className="brief-actions print-hidden flex flex-col gap-4 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-start gap-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-200">
            <FileText className="size-[18px]" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight text-white">
                Project brief · Version {latest.version}
              </h2>
              <Badge tone={auditMeta.tone} dot>
                {auditMeta.label}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-slate-500">
              Generated {formatDateTime(latest.createdAt)} ·{" "}
              {latest.auditStatus === "pass"
                ? "Every active requirement is approved and no question is open."
                : latest.auditStatus === "blocked"
                  ? "Core scope is missing. Add requirements before sharing."
                  : `${latest.audit.pendingApprovals} pending approvals · ${latest.audit.unapprovedAssumptions} unapproved assumptions · ${latest.audit.unresolvedQuestions} unresolved questions.`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center">
          <Button
            variant="secondary"
            onClick={() => setConfirmOpen(true)}
            leftIcon={<RefreshCw className="size-4" aria-hidden />}
            className="justify-center"
          >
            Regenerate
          </Button>
          <Button
            onClick={handleDownload}
            leftIcon={<Download className="size-4" aria-hidden />}
            className="justify-center"
          >
            Download PDF
          </Button>
        </div>
      </div>

      <div className="brief-actions print-hidden flex flex-col gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.018] px-4 py-3 text-[11px] leading-5 text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-start gap-2.5">
          <Printer className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
          Download PDF opens your browser’s print dialog. Choose “Save as PDF” or a printer.
          The brief has a print-friendly layout and nothing is uploaded.
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-slate-400">
          <AlertTriangle className="size-3.5 text-amber-300/80" aria-hidden />
          {percent(
            latest.content.functionalRequirements.filter(
              (requirement) => requirement.approvalStatus === "approved",
            ).length,
            Math.max(1, latest.content.functionalRequirements.length),
          )}
          % of functional items approved
        </span>
      </div>

      <BriefDocument project={project} brief={latest} />

      <div className="print-hidden mx-auto flex max-w-[920px] flex-col gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4 text-[11px] leading-5 text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <p>
          This brief is generated from the local demo project. It is a draft until the client
          signs off, even when the audit passes.
        </p>
        <Link
          href={`${base}/activity`}
          className="shrink-0 font-medium text-violet-300/90 transition hover:text-violet-200"
        >
          View activity log
        </Link>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Regenerate the project brief?"
        description={`A new version (v${latest.version + 1}) will be created from the current requirements, answers, and approvals. Version ${latest.version} stays in this project’s local history and activity log.`}
        confirmLabel="Regenerate brief"
        loading={generating}
        onConfirm={handleGenerate}
      />
    </div>
  );
}
