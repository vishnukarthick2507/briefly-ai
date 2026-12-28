"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminProjectDetail } from "@/types";
import { ConversationView } from "@/components/projects/conversation-view";
import { InternalMessagesPanel } from "@/components/projects/internal-messages-panel";
import { ProjectProvider } from "@/lib/providers/project-provider";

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
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [downloading, setDownloading] = useState(false);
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
    else setError(json?.error?.message ?? "Failed to load");
  }

  useEffect(() => {
    let active = true;
    params.then((p) => {
      setId(p.id);
      Promise.all([
        fetch(`/api/admin/projects/${p.id}`, { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/admin/users?role=developer", { cache: "no-store" }).then((r) => r.json()),
      ])
        .then(([projectJson, usersJson]) => {
          if (!active) return;
          if (projectJson.success) applyDetail(projectJson.data as AdminProjectDetail);
          else setError(projectJson.error?.message ?? "Failed to load");
          if (usersJson.success) setDevelopers(usersJson.data as DeveloperOption[]);
        })
        .catch(() => {
          if (active) setError("Failed to load");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [params]);

  async function decide(decision: "accepted" | "rejected") {
    if (!id) return;
    if (decision === "accepted" && !selectedDeveloper) {
      setActionMessage("Select Team 1 or Team 2 before accepting this project.");
      return;
    }
    const reason = decision === "rejected" ? prompt("Reason for rejection?") ?? "" : undefined;
    const response = await fetch(`/api/admin/projects/${id}/handover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reason, developerId: decision === "accepted" ? selectedDeveloper : undefined }),
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json?.success) {
      setActionMessage(json?.error?.message ?? "The review decision could not be saved.");
      return;
    }
    setActionMessage(decision === "accepted" ? `Submission accepted and assigned to ${developers.find((d) => d.id === selectedDeveloper)?.name ?? "the selected team"}. The client has been notified in the shared project chat.` : "Submission rejected.");
    await refreshDetail(id);
  }

  async function assignDeveloper() {
    if (!id) return;
    const response = await fetch(`/api/admin/projects/${id}/assignment`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ developerId: selectedDeveloper || null }),
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json?.success) {
      setActionMessage(json?.error?.message ?? "The developer could not be assigned.");
      return;
    }
    setActionMessage(selectedDeveloper ? "Developer assigned." : "Developer assignment cleared.");
    await refreshDetail(id);
  }

  async function updateStatus() {
    if (!id) return;
    const response = await fetch(`/api/admin/projects/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: selectedStatus }),
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json?.success) {
      setActionMessage(json?.error?.message ?? "The status could not be updated.");
      return;
    }
    setActionMessage(`Status updated to ${selectedStatus}.`);
    await refreshDetail(id);
  }

  async function addNote() {
    if (!id || !note.trim()) return;
    const response = await fetch(`/api/admin/projects/${id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: note }),
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json?.success) {
      setActionMessage(json?.error?.message ?? "The note could not be saved.");
      return;
    }
    setNote("");
    setActionMessage("Internal note saved.");
    await refreshDetail(id);
  }

  async function requestClarification() {
    if (!id || !clarificationSubject.trim() || !clarificationMessage.trim()) return;
    setRequestingClarification(true);
    try {
      const response = await fetch(`/api/admin/projects/${id}/clarifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: clarificationSubject, message: clarificationMessage }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success) {
        setActionMessage(json?.error?.message ?? "The clarification could not be requested.");
        return;
      }
      setClarificationSubject("");
      setClarificationMessage("");
      setActionMessage("Clarification requested.");
      await refreshDetail(id);
    } finally {
      setRequestingClarification(false);
    }
  }

  async function handleDownloadPDF() {
    if (!id) return;
    setDownloading(true);
    try {
      const response = await fetch(`/api/projects/${id}/brief/pdf?admin=1`, { cache: "no-store" });
      if (!response.ok) {
        let message = "The PDF could not be created.";
        try {
          const body = (await response.json()) as { error?: { message?: string } };
          message = body?.error?.message ?? message;
        } catch {
          // keep the default message when the error body is not JSON
        }
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const safeTitle =
        (detail?.summary.title ?? "project")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "project";
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      link.setAttribute("aria-label", `Preview brief ${safeTitle}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : "Please try again in a moment.");
    } finally {
      setDownloading(false);
    }
  }

  useEffect(() => {
  }, []);

  if (loading) return <div className="p-6 text-slate-400">Loading…</div>;
  if (error) return <div className="p-6 text-rose-400">{error}</div>;
  if (!detail) return <div className="p-6 text-slate-400">Not found.</div>;

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin" className="text-sm text-violet-300 hover:underline">
          ← Back to queue
        </Link>
        <div className="flex gap-3 text-sm">
          <Link href="/admin/projects" className="text-violet-300 hover:underline">All projects</Link>
          <Link href="/admin/clients" className="text-violet-300 hover:underline">Clients</Link>
        </div>
      </div>

      <div>
        <h1 className="text-2xl font-semibold text-white">{detail.summary.title}</h1>
        <p className="text-sm text-slate-400">{detail.summary.ownerName} · {detail.summary.ownerEmail}</p>
      </div>

      {actionMessage ? (
        <p role="status" className="rounded-xl border border-violet-400/25 bg-violet-500/10 p-3 text-sm text-violet-100">
          {actionMessage}
        </p>
      ) : null}

      <section className="rounded-xl border border-white/10 p-4">
        <h2 className="mb-2 text-lg font-medium text-white">Client</h2>
        <p className="text-slate-300">{detail.client.name} · {detail.client.email}</p>
      </section>

      <section className="rounded-xl border border-white/10 p-4">
        <h2 className="mb-2 text-lg font-medium text-white">Requirements</h2>
        <ul className="space-y-2">
          {detail.project.requirements.map((r) => (
            <li key={r.id} className="text-sm text-slate-300">
              <span className="font-mono text-violet-300">{r.code}</span> {r.title} — {r.status} / {r.approvalStatus}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-white/10 p-4">
        <h2 className="mb-2 text-lg font-medium text-white">Actions</h2>
        <div className="flex flex-wrap gap-3">
          {detail.summary.status === "submitted_for_review" ||
          (detail.summary.status === "developer_clarification_required" && detail.summary.openClarifications === 0) ? (
            <>
              <label htmlFor="accept-team" className="sr-only">Choose developer team before accepting</label>
              <select id="accept-team" value={selectedDeveloper} onChange={(e) => setSelectedDeveloper(e.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-100">
                <option value="">Select Team 1 or Team 2</option>
                {developers.map((developer) => <option key={developer.id} value={developer.id}>{developer.name || developer.email}</option>)}
              </select>
              <button onClick={() => void decide("accepted")} disabled={!selectedDeveloper} className="rounded-lg bg-emerald-600 px-4 py-2 text-white disabled:opacity-50">
                Accept
              </button>
              <button onClick={() => void decide("rejected")} className="rounded-lg bg-rose-600 px-4 py-2 text-white">
                Reject
              </button>
            </>
          ) : (
            <p className="text-sm text-slate-400">Review actions are available when a submission is awaiting review.</p>
          )}
          {detail?.summary.briefVersion && (
            <button
              onClick={() => void handleDownloadPDF()}
              disabled={downloading}
              className="rounded-lg bg-violet-600 px-4 py-2 text-white disabled:opacity-60"
            >
              {downloading ? "Preparing PDF…" : "Preview PDF"}
            </button>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-white/10 p-4">
          <h2 className="mb-2 text-lg font-medium text-white">Assignment</h2>
          <p className="mb-3 text-sm text-slate-400">
            Current developer: {detail.summary.assignedDeveloperName ?? "Unassigned"}
          </p>
          <div className="flex flex-wrap gap-2">
            <label htmlFor="assign-developer" className="sr-only">
              Assign developer
            </label>
            <select
              id="assign-developer"
              value={selectedDeveloper}
              onChange={(e) => setSelectedDeveloper(e.target.value)}
              className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="">Unassigned</option>
              {developers.map((developer) => (
                <option key={developer.id} value={developer.id}>
                  {developer.name || developer.email}
                </option>
              ))}
            </select>
            <button
              onClick={() => void assignDeveloper()}
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm text-white"
            >
              Assign developer
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-white/10 p-4">
          <h2 className="mb-2 text-lg font-medium text-white">Status</h2>
          <p className="mb-3 text-sm text-slate-400">Current status: {detail.summary.status}</p>
          <div className="flex flex-wrap gap-2">
            <label htmlFor="project-status" className="sr-only">Project status</label>
            <select
              id="project-status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="in_development">in_development</option>
              <option value="completed">completed</option>
              <option value="archived">archived</option>
            </select>
            <button
              onClick={() => void updateStatus()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white"
            >
              Update status
            </button>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-white/10 p-4">
        <h2 className="mb-2 text-lg font-medium text-white">Developer notes</h2>
        <div className="mb-3 space-y-2">
          {detail.notes.map((n) => (
            <div key={n.id} className="rounded-lg bg-white/5 p-3 text-sm text-slate-300">
              {n.body}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="flex-1 rounded-lg border border-white/10 bg-transparent p-2 text-white"
            placeholder="Add a private note…"
          />
          <button onClick={() => void addNote()} className="rounded-lg bg-violet-600 px-4 py-2 text-white">
            Add
          </button>
        </div>
      </section>

      {/* Clarification requests */}
      <section className="rounded-xl border border-white/10 p-4 space-y-3">
        <h2 className="text-lg font-medium text-white">Clarification requests</h2>
        {(detail.clarifications ?? []).length === 0 ? (
          <p className="text-sm text-slate-400">No clarification requests yet.</p>
        ) : (
          <ul className="space-y-3">
            {detail.clarifications.map((c) => (
              <li key={c.id} className="rounded-lg bg-white/5 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-white">{c.subject}</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-slate-300">{c.status}</span>
                </div>
                <p className="mt-1 text-slate-300 whitespace-pre-wrap">{c.message}</p>
                {c.responses?.length ? (
                  <ul className="mt-2 space-y-1 border-l border-white/10 pl-3">
                    {c.responses.map((r) => (
                      <li key={r.id} className="text-xs text-slate-400">
                        <span className="text-slate-200">{r.respondedByName ?? "Client"}:</span> {r.message}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-2 border-t border-white/5 pt-3">
          <input
            value={clarificationSubject}
            onChange={(e) => setClarificationSubject(e.target.value)}
            placeholder="Subject"
            className="w-full rounded-lg border border-white/10 bg-transparent p-2 text-white"
          />
          <textarea
            value={clarificationMessage}
            onChange={(e) => setClarificationMessage(e.target.value)}
            placeholder="Message to the client"
            rows={3}
            className="w-full rounded-lg border border-white/10 bg-transparent p-2 text-white"
          />
          <button
            onClick={() => void requestClarification()}
            disabled={requestingClarification || !clarificationSubject.trim() || !clarificationMessage.trim()}
            className="rounded-lg bg-violet-600 px-4 py-2 text-white disabled:opacity-50"
          >
            {requestingClarification ? "Requesting…" : "Request clarification"}
          </button>
        </div>
      </section>

      {/* Audit history */}
      <section className="rounded-xl border border-white/10 p-4 space-y-3">
        <h2 className="text-lg font-medium text-white">Audit history</h2>
        {(detail.audit ?? []).length === 0 ? (
          <p className="text-sm text-slate-400">No audit events yet.</p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {detail.audit.map((e) => (
              <li key={e.id} className="rounded-lg bg-white/5 p-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-white">{e.title}</span>
                  <span className="text-[10px] text-slate-500">{new Date(e.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{e.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Internal messages */}
      {id && <InternalMessagesPanel projectId={id} />}

      {/* Conversation Section */}
      {id && (
        <ProjectProvider>
          <ConversationView
            projectId={id}
            projectTitle={detail.summary.title}
            assignedDeveloperName={detail.summary.assignedDeveloperName}
            assignedDeveloperId={detail.summary.assignedDeveloperId}
            adminMode
          />
        </ProjectProvider>
      )}

    </div>
  );
}