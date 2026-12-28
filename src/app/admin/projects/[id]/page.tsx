"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  History,
  Loader2,
  MessageSquare,
  ShieldCheck,
  User,
  Users,
  XCircle,
} from "lucide-react";
import type { AdminProjectDetail } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConversationView } from "@/components/projects/conversation-view";
import { InternalMessagesPanel } from "@/components/projects/internal-messages-panel";
import { ProjectProvider } from "@/lib/providers/project-provider";
import { APPROVAL_STATUS_META, PROJECT_STATUS_META, REQUIREMENT_STATUS_META } from "@/lib/status";
import { compareDeveloperTeamNames } from "@/lib/developer-teams";
import { formatDate } from "@/lib/utils";

interface DeveloperOption {
  id: string;
  name: string;
  email: string;
}

export default function AdminProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminProjectDetail | null>(null);
  const [developers, setDevelopers] = useState<DeveloperOption[]>([]);
  const [selectedDeveloper, setSelectedDeveloper] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("in_development");
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [clarificationSubject, setClarificationSubject] = useState("");
  const [clarificationMessage, setClarificationMessage] = useState("");
  const [requestingClarification, setRequestingClarification] = useState(false);

  function applyDetail(next: AdminProjectDetail) {
    setDetail(next);
    setSelectedDeveloper(next.summary.assignedDeveloperId ?? "");
    const currentStatus = next.summary.status;
    setSelectedStatus(
      currentStatus === "in_development" || currentStatus === "completed" || currentStatus === "archived"
        ? currentStatus
        : "in_development",
    );
  }

  async function refreshDetail(projectId: string) {
    const r = await fetch(`/api/admin/projects/${projectId}`, { cache: "no-store" });
    const json = await r.json();
    if (r.ok && json.success) applyDetail(json.data as AdminProjectDetail);
    else setError(json?.error?.message ?? "Failed to load project");
  }

  useEffect(() => {
    let active = true;
    params.then(async (p) => {
      setId(p.id);
      try {
        const [projectJson, initialUsersJson] = await Promise.all([
          fetch(`/api/admin/projects/${p.id}`, { cache: "no-store" }).then((r) => r.json()),
          fetch("/api/admin/users?role=developer", { cache: "no-store" }).then((r) => r.json()),
        ]);
        let usersJson = initialUsersJson;
        // Auto-provision Team 1 through Team 10 idempotently if any demo teams are missing.
        const existingEmails = new Set(
          ((usersJson.data ?? []) as DeveloperOption[]).map((d) => d.email.toLowerCase()),
        );
        const missingDemoTeam = Array.from({ length: 10 }, (_, i) => `team${i + 1}@briefly-ai.demo`).some(
          (email) => !existingEmails.has(email),
        );
        if (usersJson.success && missingDemoTeam) {
          await fetch("/api/admin/developer-teams/setup", { method: "POST" });
          usersJson = await fetch("/api/admin/users?role=developer", { cache: "no-store" }).then((r) => r.json());
        }
        if (!active) return;
        if (projectJson.success) applyDetail(projectJson.data as AdminProjectDetail);
        else setError(projectJson.error?.message ?? "Failed to load project");
        if (usersJson.success) {
          const sorted = [...(usersJson.data as DeveloperOption[])].sort((a, b) =>
            compareDeveloperTeamNames(a.name || a.email, b.name || b.email),
          );
          setDevelopers(sorted);
        }
      } catch {
        if (active) setError("Failed to load project");
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [params]);

  async function decide(decision: "accepted" | "rejected", reasonOverride?: string) {
    if (!id || deciding) return;
    if (decision === "accepted" && !selectedDeveloper) {
      setActionMessage({
        type: "error",
        text: "Select a developer team (Team 1–Team 10) before accepting this project.",
      });
      return;
    }
    setDeciding(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/projects/${id}/handover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reason: decision === "rejected" ? (reasonOverride ?? rejectReason).trim() : undefined,
          developerId: decision === "accepted" ? selectedDeveloper : undefined,
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success) {
        setActionMessage({
          type: "error",
          text: json?.error?.message ?? "The review decision could not be saved.",
        });
        return;
      }
      const teamName =
        json.data?.developerName ??
        developers.find((d) => d.id === selectedDeveloper)?.name ??
        "the selected team";
      setRejectModalOpen(false);
      setRejectReason("");
      setActionMessage({
        type: "success",
        text:
          decision === "accepted"
            ? `Accepted and assigned to ${teamName}. Client and team have been notified in the shared conversation.`
            : "Submission rejected. The client has been notified in the shared conversation.",
      });
      await refreshDetail(id);
    } catch {
      setActionMessage({
        type: "error",
        text: "Network error while saving the decision. Please try again.",
      });
    } finally {
      setDeciding(false);
    }
  }

  async function assignDeveloper() {
    if (!id || assigning) return;
    setAssigning(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/projects/${id}/assignment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ developerId: selectedDeveloper || null }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success) {
        setActionMessage({
          type: "error",
          text: json?.error?.message ?? "The developer could not be assigned.",
        });
        return;
      }
      const teamName =
        json.data?.developerName ??
        developers.find((d) => d.id === selectedDeveloper)?.name ??
        null;
      setActionMessage({
        type: "success",
        text: teamName ? `Assigned to ${teamName}.` : "Developer assignment cleared.",
      });
      await refreshDetail(id);
    } finally {
      setAssigning(false);
    }
  }

  async function updateStatus() {
    if (!id || updatingStatus) return;
    setUpdatingStatus(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/projects/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: selectedStatus }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success) {
        setActionMessage({
          type: "error",
          text: json?.error?.message ?? "The status could not be updated.",
        });
        return;
      }
      setActionMessage({
        type: "success",
        text: `Status updated to ${selectedStatus.replace(/_/g, " ")}.`,
      });
      await refreshDetail(id);
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function addNote() {
    if (!id || !note.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const response = await fetch(`/api/admin/projects/${id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: note.trim() }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success) {
        setActionMessage({
          type: "error",
          text: json?.error?.message ?? "The note could not be saved.",
        });
        return;
      }
      setNote("");
      setActionMessage({ type: "success", text: "Internal note saved." });
      await refreshDetail(id);
    } finally {
      setSavingNote(false);
    }
  }

  async function requestClarification() {
    if (!id || !clarificationSubject.trim() || !clarificationMessage.trim() || requestingClarification) return;
    setRequestingClarification(true);
    try {
      const response = await fetch(`/api/admin/projects/${id}/clarifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: clarificationSubject, message: clarificationMessage }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success) {
        setActionMessage({
          type: "error",
          text: json?.error?.message ?? "The clarification could not be requested.",
        });
        return;
      }
      setClarificationSubject("");
      setClarificationMessage("");
      setActionMessage({ type: "success", text: "Clarification requested from the client." });
      await refreshDetail(id);
    } finally {
      setRequestingClarification(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-400">
        <Loader2 className="mr-2 size-5 animate-spin text-violet-400" aria-hidden />
        Loading project review…
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="mx-auto max-w-4xl rounded-xl border border-rose-400/25 bg-rose-500/10 p-4 text-rose-200">
        {error}
      </div>
    );
  }
  if (!detail || !id) {
    return <div className="p-6 text-slate-400">Project not found.</div>;
  }

  const statusMeta = PROJECT_STATUS_META[detail.summary.status] ?? {
    label: detail.summary.status,
    tone: "neutral" as const,
  };
  const briefVersion = detail.project.briefs[0]?.version ?? detail.summary.briefVersion;
  const openClarifications = detail.summary.openClarifications ?? 0;
  const canDecide =
    detail.summary.status === "submitted_for_review" ||
    detail.summary.status === "developer_clarification_required";
  const pdfInlineUrl = `/api/projects/${id}/brief/pdf?admin=1&inline=1`;
  const pdfDownloadUrl = `/api/projects/${id}/brief/pdf?admin=1&download=1`;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      {/* Top nav */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm text-violet-300 hover:text-violet-200">
          <ArrowLeft className="size-4" aria-hidden /> Back to dashboard
        </Link>
        <div className="flex flex-wrap gap-4 text-sm">
          <Link href="/admin/projects" className="text-slate-400 hover:text-white">All projects</Link>
          <Link href="/admin/developers" className="text-slate-400 hover:text-white">Teams</Link>
          <Link href="/developer/teams" className="text-emerald-300 hover:text-emerald-200">
            Developer Portal ↗
          </Link>
        </div>
      </div>

      {/* Header card */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#0b0f1c] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusMeta.tone} dot>{statusMeta.label}</Badge>
              {detail.summary.assignedDeveloperName ? (
                <Badge tone="green" dot>Assigned to {detail.summary.assignedDeveloperName}</Badge>
              ) : (
                <Badge tone="amber">Unassigned</Badge>
              )}
              {briefVersion ? <Badge tone="violet">Brief v{briefVersion}</Badge> : null}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {detail.summary.title}
            </h1>
            <p className="text-sm leading-6 text-slate-300">{detail.project.description}</p>
          </div>
          {briefVersion ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowPdfPreview((v) => !v)}
                leftIcon={<FileText className="size-4" aria-hidden />}
              >
                {showPdfPreview ? "Hide PDF" : "Preview PDF"}
              </Button>
              <a
                href={pdfInlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
              >
                <ExternalLink className="size-3.5" aria-hidden />
                Open tab
              </a>
              <a
                href={pdfDownloadUrl}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
              >
                <Download className="size-3.5" aria-hidden />
                Download
              </a>
            </div>
          ) : null}
        </div>

        <div className="mt-5 grid gap-4 border-t border-white/[0.06] pt-4 text-sm sm:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <User className="mt-0.5 size-4 text-violet-300" aria-hidden />
            <div>
              <p className="text-xs text-slate-500">Client</p>
              <p className="font-medium text-slate-200">{detail.client.name || "Guest Client"}</p>
              <p className="text-xs text-slate-400">{detail.client.email || "Guest session"}</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Users className="mt-0.5 size-4 text-emerald-300" aria-hidden />
            <div>
              <p className="text-xs text-slate-500">Assigned team</p>
              <p className="font-medium text-slate-200">
                {detail.summary.assignedDeveloperName ?? "Not assigned yet"}
              </p>
              {detail.project.assignedAt ? (
                <p className="text-xs text-slate-400">Since {formatDate(detail.project.assignedAt)}</p>
              ) : null}
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Calendar className="mt-0.5 size-4 text-sky-300" aria-hidden />
            <div>
              <p className="text-xs text-slate-500">Submitted</p>
              <p className="font-medium text-slate-200">
                {detail.project.submittedAt ? formatDate(detail.project.submittedAt) : "Not submitted"}
              </p>
              <p className="text-xs text-slate-400">{detail.project.requirements.length} requirements</p>
            </div>
          </div>
        </div>
      </section>

      {/* Prominent One-Click Review & Team Assignment Panel */}
      <section className="rounded-3xl border border-violet-400/25 bg-gradient-to-br from-violet-950/40 via-[#0d1122] to-[#0a0f1c] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-300">
              <ShieldCheck className="size-3.5" aria-hidden />
              Handover Review Decision
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">
              {canDecide ? "Select a developer team and decide" : "Review status"}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {canDecide
                ? "Acceptance and team assignment are saved atomically in one click. Client and selected team are notified automatically."
                : "This project has already moved past initial submission review."}
            </p>
          </div>
        </div>

        {openClarifications > 0 && canDecide ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
            <AlertTriangle className="size-4 shrink-0 text-amber-300" aria-hidden />
            There {openClarifications === 1 ? "is" : "are"} {openClarifications} open clarification{" "}
            {openClarifications === 1 ? "request" : "requests"}. Resolve before accepting this project.
          </div>
        ) : null}

        {actionMessage ? (
          <div
            role="status"
            className={`mt-4 flex items-center gap-2 rounded-xl border p-3 text-sm ${
              actionMessage.type === "success"
                ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-100"
                : actionMessage.type === "error"
                  ? "border-rose-400/25 bg-rose-500/10 text-rose-100"
                  : "border-violet-400/25 bg-violet-500/10 text-violet-100"
            }`}
          >
            {actionMessage.type === "success" ? (
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
            ) : actionMessage.type === "error" ? (
              <XCircle className="size-4 shrink-0" aria-hidden />
            ) : null}
            <span>{actionMessage.text}</span>
          </div>
        ) : null}

        {canDecide ? (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <label htmlFor="accept-team" className="sr-only">
              Select developer team
            </label>
            <select
              id="accept-team"
              value={selectedDeveloper}
              onChange={(e) => setSelectedDeveloper(e.target.value)}
              disabled={deciding}
              className="min-w-[220px] rounded-xl border border-white/15 bg-[#090d1a] px-4 py-2.5 text-sm font-medium text-white focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/25"
            >
              <option value="">Select Team 1–Team 10…</option>
              {developers.map((developer) => (
                <option key={developer.id} value={developer.id}>
                  {developer.name || developer.email}
                </option>
              ))}
            </select>
            <Button
              variant="primary"
              loading={deciding}
              disabled={!selectedDeveloper || openClarifications > 0 || deciding}
              onClick={() => void decide("accepted")}
              className="bg-emerald-600 hover:bg-emerald-500"
              leftIcon={<CheckCircle2 className="size-4" aria-hidden />}
            >
              Accept &amp; Assign
            </Button>
            <Button
              variant="danger"
              disabled={deciding}
              onClick={() => setRejectModalOpen(true)}
              leftIcon={<XCircle className="size-4" aria-hidden />}
            >
              Reject
            </Button>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-white/[0.06] pt-4">
            <div className="flex items-center gap-2">
              <label htmlFor="reassign-dev" className="text-xs text-slate-400">Team:</label>
              <select
                id="reassign-dev"
                value={selectedDeveloper}
                onChange={(e) => setSelectedDeveloper(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#090d1a] px-3 py-1.5 text-xs text-white"
              >
                <option value="">Unassigned</option>
                {developers.map((dev) => (
                  <option key={dev.id} value={dev.id}>{dev.name || dev.email}</option>
                ))}
              </select>
              <Button size="sm" variant="secondary" loading={assigning} onClick={() => void assignDeveloper()}>
                Update team
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="project-status" className="text-xs text-slate-400">Status:</label>
              <select
                id="project-status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#090d1a] px-3 py-1.5 text-xs text-white"
              >
                <option value="in_development">In development</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
              <Button size="sm" variant="secondary" loading={updatingStatus} onClick={() => void updateStatus()}>
                Update status
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Inline PDF Preview */}
      {showPdfPreview && briefVersion ? (
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <span className="text-sm font-medium text-white">
              Project Brief PDF Preview (v{briefVersion})
            </span>
            <a href={pdfInlineUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-violet-300 hover:underline">
              Open in new tab ↗
            </a>
          </div>
          <iframe src={pdfInlineUrl} title={`PDF preview for ${detail.summary.title}`} className="h-[640px] w-full bg-white" />
        </Card>
      ) : null}

      {/* Main 2-column content */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Complete Project Info */}
          <Card className="space-y-4 p-5">
            <h2 className="text-base font-semibold text-white">Project overview &amp; metadata</h2>
            {detail.project.initialIdea ? (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Initial idea</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-300">{detail.project.initialIdea}</p>
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              {detail.project.industry ? (
                <div className="rounded-xl bg-white/[0.03] p-3">
                  <p className="text-[11px] text-slate-500">Industry</p>
                  <p className="text-sm text-slate-200">{detail.project.industry}</p>
                </div>
              ) : null}
              {detail.project.targetAudience ? (
                <div className="rounded-xl bg-white/[0.03] p-3">
                  <p className="text-[11px] text-slate-500">Target audience</p>
                  <p className="text-sm text-slate-200">{detail.project.targetAudience}</p>
                </div>
              ) : null}
              {detail.project.budget ? (
                <div className="rounded-xl bg-white/[0.03] p-3">
                  <p className="text-[11px] text-slate-500">Budget</p>
                  <p className="text-sm text-slate-200">{detail.project.budget}</p>
                </div>
              ) : null}
              {detail.project.timeline ? (
                <div className="rounded-xl bg-white/[0.03] p-3">
                  <p className="text-[11px] text-slate-500">Timeline</p>
                  <p className="text-sm text-slate-200">{detail.project.timeline}</p>
                </div>
              ) : null}
            </div>
          </Card>

          {/* Requirements */}
          <Card className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Submitted requirements</h2>
              <span className="text-xs text-slate-500">{detail.project.requirements.length} total</span>
            </div>
            {detail.project.requirements.length === 0 ? (
              <p className="text-sm text-slate-500">No requirements captured yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {detail.project.requirements.map((r) => {
                  const reqMeta = REQUIREMENT_STATUS_META[r.status];
                  const appMeta = APPROVAL_STATUS_META[r.approvalStatus];
                  return (
                    <li key={r.id} className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-violet-300">{r.code}</span>
                          <span className="text-sm font-medium text-white">{r.title}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={reqMeta.tone}>{reqMeta.label}</Badge>
                          <Badge tone={appMeta.tone}>{appMeta.label}</Badge>
                        </div>
                      </div>
                      {r.description ? <p className="mt-1.5 text-xs leading-5 text-slate-300">{r.description}</p> : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Shared conversation */}
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <MessageSquare className="size-4 text-violet-300" aria-hidden />
              Shared Conversation (Client · {detail.summary.assignedDeveloperName ?? "Unassigned Team"} · Admin)
            </div>
            <ProjectProvider>
              <ConversationView
                projectId={id}
                projectTitle={detail.summary.title}
                assignedDeveloperName={detail.summary.assignedDeveloperName}
                assignedDeveloperId={detail.summary.assignedDeveloperId}
                adminMode
              />
            </ProjectProvider>
          </section>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          {/* Submission history */}
          <Card className="space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <History className="size-4 text-violet-300" aria-hidden />
              Submission history
            </h2>
            {(detail.submissions ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No submissions recorded yet.</p>
            ) : (
              <ul className="space-y-2">
                {detail.submissions.map((sub, idx) => (
                  <li key={sub.id} className="rounded-xl bg-white/[0.03] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-white">
                        v{detail.submissions.length - idx} · Brief v{sub.briefVersion}
                      </span>
                      <Badge tone={sub.decision === "accepted" ? "green" : sub.decision === "rejected" ? "rose" : "amber"}>
                        {sub.decision ?? "pending"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-slate-400">{formatDate(sub.createdAt)}</p>
                    {sub.decisionReason ? <p className="mt-1 text-slate-300">Reason: {sub.decisionReason}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Notes */}
          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-semibold text-white">Internal admin notes</h2>
            <div className="space-y-2">
              {detail.notes.length === 0 ? (
                <p className="text-xs text-slate-500">No internal notes yet.</p>
              ) : (
                detail.notes.map((n) => (
                  <div key={n.id} className="rounded-xl bg-white/[0.03] p-3 text-xs text-slate-200">
                    <p className="whitespace-pre-wrap">{n.body}</p>
                    <p className="mt-1 text-[10px] text-slate-500">{formatDate(n.createdAt)}</p>
                  </div>
                ))
              )}
            </div>
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="flex-1 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-white focus:border-violet-400/50 focus:outline-none"
                placeholder="Add a note for the team…"
              />
              <Button size="sm" loading={savingNote} disabled={!note.trim()} onClick={() => void addNote()}>
                Add
              </Button>
            </div>
          </Card>

          {/* Internal messages */}
          <InternalMessagesPanel projectId={id} adminMode />

          {/* Clarifications */}
          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-semibold text-white">Clarification requests</h2>
            {(detail.clarifications ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No clarification requests yet.</p>
            ) : (
              <ul className="space-y-2">
                {detail.clarifications.map((c) => (
                  <li key={c.id} className="rounded-xl bg-white/[0.03] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-white">{c.subject}</span>
                      <Badge tone={c.status === "open" ? "amber" : "green"}>{c.status}</Badge>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-slate-300">{c.message}</p>
                    {c.responses?.length ? (
                      <ul className="mt-2 space-y-1 border-l border-white/10 pl-3">
                        {c.responses.map((r) => (
                          <li key={r.id} className="text-slate-400">
                            <span className="text-slate-200">{r.respondedByName ?? "Client"}:</span> {r.message}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <div className="space-y-2 border-t border-white/[0.06] pt-3">
              <input
                value={clarificationSubject}
                onChange={(e) => setClarificationSubject(e.target.value)}
                placeholder="Subject"
                className="w-full rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-white"
              />
              <textarea
                value={clarificationMessage}
                onChange={(e) => setClarificationMessage(e.target.value)}
                placeholder="Message to the client"
                rows={2}
                className="w-full rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-white"
              />
              <Button
                size="sm"
                variant="secondary"
                loading={requestingClarification}
                disabled={!clarificationSubject.trim() || !clarificationMessage.trim()}
                onClick={() => void requestClarification()}
              >
                Request clarification
              </Button>
            </div>
          </Card>

          {/* Audit history */}
          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-semibold text-white">Audit history</h2>
            {(detail.audit ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No audit events yet.</p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {detail.audit.map((e) => (
                  <li key={e.id} className="rounded-xl bg-white/[0.03] p-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-white">{e.title}</span>
                      <span className="text-[10px] text-slate-500">{new Date(e.createdAt).toLocaleString()}</span>
                    </div>
                    {e.detail ? <p className="mt-0.5 text-slate-400">{e.detail.replace(/_/g, " ").replace(" → ", " to ")}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* Reject Confirmation Modal (replaces native browser prompt) */}
      {rejectModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-modal-title"
        >
          <Card className="w-full max-w-md space-y-4 p-6">
            <div>
              <h3 id="reject-modal-title" className="text-lg font-semibold text-white">
                Reject submission
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Provide a clear reason so the client knows what to revise. The decision and message
                will be posted to the shared project conversation.
              </p>
            </div>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={4}
              placeholder="Explain why this submission is rejected (optional but recommended)…"
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-white placeholder:text-slate-500 focus:border-rose-400/50 focus:outline-none focus:ring-2 focus:ring-rose-400/20"
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={deciding}
                onClick={() => setRejectModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deciding}
                onClick={() => void decide("rejected")}
              >
                Confirm rejection
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
