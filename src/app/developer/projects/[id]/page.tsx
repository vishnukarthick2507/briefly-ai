"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Download,
  ExternalLink,
  FileText,
  History,
  Loader2,
  LogOut,
  MessageSquare,
  ShieldAlert,
  User,
} from "lucide-react";
import type { AdminProjectDetail } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConversationView } from "@/components/projects/conversation-view";
import { InternalMessagesPanel } from "@/components/projects/internal-messages-panel";
import { ProjectProvider } from "@/lib/providers/project-provider";
import { APPROVAL_STATUS_META, PROJECT_STATUS_META, REQUIREMENT_STATUS_META } from "@/lib/status";
import { formatDate } from "@/lib/utils";

interface DeveloperProfile {
  id: string;
  name: string;
  email: string;
  role: string;
}

export default function DeveloperProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [developer, setDeveloper] = useState<DeveloperProfile | null>(null);
  const [detail, setDetail] = useState<AdminProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function load(id: string) {
    setError(null);
    setForbidden(false);
    try {
      const res = await fetch(`/api/developer/projects/${id}`, { cache: "no-store" });
      if (res.status === 401) {
        router.push("/developer/teams");
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? "Could not load project.");
      }
      setDeveloper(json.data.developer as DeveloperProfile);
      setDetail(json.data.detail as AdminProjectDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load project.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    params.then((p) => {
      if (!active) return;
      setProjectId(p.id);
      void load(p.id);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  async function updateStatus(nextStatus: "in_development" | "completed") {
    if (!projectId || updatingStatus) return;
    setUpdatingStatus(true);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/developer/projects/${projectId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? "Could not update status.");
      }
      setStatusMessage(`Project status updated to ${nextStatus.replace(/_/g, " ")}.`);
      await load(projectId);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060711] text-slate-400">
        <Loader2 className="mr-2 size-5 animate-spin text-violet-400" aria-hidden />
        Loading assigned project…
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060711] p-6">
        <Card className="max-w-md space-y-4 p-6 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-500/10">
            <ShieldAlert className="size-6 text-rose-300" aria-hidden />
          </div>
          <h1 className="text-xl font-semibold text-white">Access restricted</h1>
          <p className="text-sm text-slate-400">
            This project is not assigned to your developer team. You can only access projects
            assigned directly to your account.
          </p>
          <Link
            href="/developer"
            className="inline-flex w-full items-center justify-center rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Back to Developer Dashboard
          </Link>
        </Card>
      </div>
    );
  }

  if (error || !detail || !projectId) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Link href="/developer" className="inline-flex items-center gap-1.5 text-sm text-violet-300 hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Back to dashboard
        </Link>
        <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error ?? "Project not found."}
        </div>
      </div>
    );
  }

  const statusMeta = PROJECT_STATUS_META[detail.summary.status] ?? {
    label: detail.summary.status,
    tone: "neutral" as const,
  };
  const briefVersion = detail.project.briefs[0]?.version ?? detail.summary.briefVersion;
  const pdfInlineUrl = `/api/projects/${projectId}/brief/pdf?team=1&inline=1`;
  const pdfDownloadUrl = `/api/projects/${projectId}/brief/pdf?team=1&download=1`;

  return (
    <div className="min-h-screen bg-[#060711] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#060711]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
          <Link
            href="/developer"
            className="inline-flex items-center gap-2 text-sm text-slate-300 transition hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Back to {developer?.name || "Developer"} Dashboard
          </Link>
          <div className="flex items-center gap-2">
            <Badge tone="green" dot>
              {developer?.name || "Developer"}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await fetch("/api/developer/session", { method: "DELETE" });
                router.push("/developer/teams");
              }}
              leftIcon={<LogOut className="size-3.5" aria-hidden />}
            >
              Switch team
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {/* Project Header */}
        <section className="rounded-3xl border border-white/[0.08] bg-[#0b0f1c] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusMeta.tone} dot>
                  {statusMeta.label}
                </Badge>
                {briefVersion ? <Badge tone="violet">Brief v{briefVersion}</Badge> : null}
                <Badge tone="slate">{detail.project.industry}</Badge>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                {detail.summary.title}
              </h1>
              <p className="text-sm leading-6 text-slate-300">{detail.project.description}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {briefVersion ? (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setShowPdfPreview((v) => !v)}
                    leftIcon={<FileText className="size-4" aria-hidden />}
                  >
                    {showPdfPreview ? "Hide PDF preview" : "Preview PDF"}
                  </Button>
                  <a
                    href={pdfDownloadUrl}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                  >
                    <Download className="size-3.5" aria-hidden />
                    Download PDF
                  </a>
                  <a
                    href={pdfInlineUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                  >
                    <ExternalLink className="size-3.5" aria-hidden />
                    Open tab
                  </a>
                </>
              ) : null}
            </div>
          </div>

          <div className="mt-6 grid gap-4 border-t border-white/[0.06] pt-5 sm:grid-cols-3">
            <div className="flex items-start gap-2.5 text-sm">
              <User className="mt-0.5 size-4 text-violet-300" aria-hidden />
              <div>
                <p className="text-xs text-slate-500">Client</p>
                <p className="font-medium text-slate-200">{detail.client.name || "Guest Client"}</p>
                {detail.client.email ? (
                  <p className="text-xs text-slate-400">{detail.client.email}</p>
                ) : null}
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-sm">
              <Calendar className="mt-0.5 size-4 text-emerald-300" aria-hidden />
              <div>
                <p className="text-xs text-slate-500">Assigned date</p>
                <p className="font-medium text-slate-200">
                  {detail.project.assignedAt ? formatDate(detail.project.assignedAt) : "Recently assigned"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={updatingStatus}
                disabled={detail.summary.status === "in_development"}
                onClick={() => void updateStatus("in_development")}
              >
                Mark In Development
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={updatingStatus}
                disabled={detail.summary.status === "completed"}
                onClick={() => void updateStatus("completed")}
              >
                Mark Completed
              </Button>
            </div>
          </div>

          {statusMessage ? (
            <p role="status" className="mt-4 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-100">
              {statusMessage}
            </p>
          ) : null}
        </section>

        {/* Inline PDF Preview */}
        {showPdfPreview && briefVersion ? (
          <Card className="overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <span className="text-sm font-medium text-white">
                Project Brief PDF Preview (v{briefVersion})
              </span>
              <a
                href={pdfInlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-violet-300 hover:underline"
              >
                Open full screen ↗
              </a>
            </div>
            <iframe
              src={pdfInlineUrl}
              title={`Brief PDF for ${detail.summary.title}`}
              className="h-[640px] w-full bg-white"
            />
          </Card>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left 2 columns: Requirements, Idea, Shared Chat */}
          <div className="space-y-6 lg:col-span-2">
            {/* Initial idea & metadata */}
            <Card className="space-y-4 p-5">
              <h2 className="text-base font-semibold text-white">Project brief details</h2>
              {detail.project.initialIdea ? (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Initial client idea
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                    {detail.project.initialIdea}
                  </p>
                </div>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                {detail.project.targetAudience ? (
                  <div className="rounded-xl bg-white/[0.03] p-3">
                    <p className="text-[11px] text-slate-500">Target audience</p>
                    <p className="mt-0.5 text-sm text-slate-200">{detail.project.targetAudience}</p>
                  </div>
                ) : null}
                {detail.project.expectedOutcome ? (
                  <div className="rounded-xl bg-white/[0.03] p-3">
                    <p className="text-[11px] text-slate-500">Expected outcome</p>
                    <p className="mt-0.5 text-sm text-slate-200">{detail.project.expectedOutcome}</p>
                  </div>
                ) : null}
                {detail.project.budget ? (
                  <div className="rounded-xl bg-white/[0.03] p-3">
                    <p className="text-[11px] text-slate-500">Budget</p>
                    <p className="mt-0.5 text-sm text-slate-200">{detail.project.budget}</p>
                  </div>
                ) : null}
                {detail.project.timeline ? (
                  <div className="rounded-xl bg-white/[0.03] p-3">
                    <p className="text-[11px] text-slate-500">Timeline</p>
                    <p className="mt-0.5 text-sm text-slate-200">{detail.project.timeline}</p>
                  </div>
                ) : null}
              </div>
              {detail.project.constraints ? (
                <div className="rounded-xl bg-white/[0.03] p-3">
                  <p className="text-[11px] text-slate-500">Constraints</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-200">
                    {detail.project.constraints}
                  </p>
                </div>
              ) : null}
            </Card>

            {/* Requirements */}
            <Card className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">Requirements</h2>
                <span className="text-xs text-slate-500">
                  {detail.project.requirements.length} total
                </span>
              </div>
              {detail.project.requirements.length === 0 ? (
                <p className="text-sm text-slate-500">No requirements captured yet.</p>
              ) : (
                <ul className="space-y-3">
                  {detail.project.requirements.map((req) => {
                    const reqMeta = REQUIREMENT_STATUS_META[req.status];
                    const appMeta = APPROVAL_STATUS_META[req.approvalStatus];
                    return (
                      <li
                        key={req.id}
                        className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-violet-300">
                              {req.code}
                            </span>
                            <span className="text-sm font-medium text-white">{req.title}</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Badge tone={reqMeta.tone}>{reqMeta.label}</Badge>
                            <Badge tone={appMeta.tone}>{appMeta.label}</Badge>
                          </div>
                        </div>
                        <p className="mt-1.5 text-xs leading-5 text-slate-300">{req.description}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Shared Client–Developer–Admin Conversation */}
            <section className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <MessageSquare className="size-4 text-violet-300" aria-hidden />
                Shared Project Conversation (Client · {developer?.name} · Admin)
              </div>
              <ProjectProvider>
                <ConversationView
                  projectId={projectId}
                  projectTitle={detail.summary.title}
                  assignedDeveloperName={detail.summary.assignedDeveloperName}
                  assignedDeveloperId={detail.summary.assignedDeveloperId}
                  externalAccess
                />
              </ProjectProvider>
            </section>
          </div>

          {/* Right column: Notes, Clarifications, Submissions, Internal chat, Audit */}
          <div className="space-y-6">
            {/* Submissions */}
            <Card className="space-y-3 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <History className="size-4 text-violet-300" aria-hidden />
                Submission history
              </h2>
              {(detail.submissions ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">No submissions yet.</p>
              ) : (
                <ul className="space-y-2">
                  {detail.submissions.map((sub, idx) => (
                    <li key={sub.id} className="rounded-xl bg-white/[0.03] p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-white">
                          Submission v{detail.submissions.length - idx} · Brief v{sub.briefVersion}
                        </span>
                        <Badge
                          tone={
                            sub.decision === "accepted"
                              ? "green"
                              : sub.decision === "rejected"
                                ? "rose"
                                : "amber"
                          }
                        >
                          {sub.decision ?? "pending"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-slate-400">{formatDate(sub.createdAt)}</p>
                      {sub.decisionReason ? (
                        <p className="mt-1 text-slate-300">Note: {sub.decisionReason}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Admin instructions / notes */}
            <Card className="space-y-3 p-5">
              <h2 className="text-sm font-semibold text-white">Admin notes & instructions</h2>
              {(detail.notes ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">No internal notes yet.</p>
              ) : (
                <ul className="space-y-2">
                  {detail.notes.map((n) => (
                    <li key={n.id} className="rounded-xl bg-white/[0.03] p-3 text-xs text-slate-200">
                      <p className="whitespace-pre-wrap">{n.body}</p>
                      <p className="mt-1 text-[10px] text-slate-500">{formatDate(n.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Internal Team Messages (Admin <-> Developer only) */}
            <InternalMessagesPanel projectId={projectId} />

            {/* Clarifications */}
            <Card className="space-y-3 p-5">
              <h2 className="text-sm font-semibold text-white">Clarification requests</h2>
              {(detail.clarifications ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">No clarification requests.</p>
              ) : (
                <ul className="space-y-2">
                  {detail.clarifications.map((c) => (
                    <li key={c.id} className="rounded-xl bg-white/[0.03] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">{c.subject}</span>
                        <Badge tone={c.status === "open" ? "amber" : "green"}>{c.status}</Badge>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-slate-300">{c.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Activity timeline */}
            <Card className="space-y-3 p-5">
              <h2 className="text-sm font-semibold text-white">Activity timeline</h2>
              {(detail.audit ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">No activity recorded yet.</p>
              ) : (
                <ul className="max-h-72 space-y-2 overflow-y-auto">
                  {detail.audit.map((event) => (
                    <li key={event.id} className="rounded-xl bg-white/[0.03] p-2.5 text-xs">
                      <p className="font-medium text-slate-200">{event.title}</p>
                      {event.detail ? <p className="mt-0.5 text-slate-400">{event.detail.replace(/_/g, " ").replace(" → ", " to ")}</p> : null}
                      <p className="mt-1 text-[10px] text-slate-500">
                        {new Date(event.createdAt).toLocaleString()}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
