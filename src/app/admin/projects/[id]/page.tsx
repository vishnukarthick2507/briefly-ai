"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminProjectDetail } from "@/types";

export default function AdminProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    params.then((p) => {
      setId(p.id);
      fetch(`/api/admin/projects/${p.id}`)
        .then((r) => r.json())
        .then((json) => {
          if (json.success) setDetail(json.data);
          else setError(json.error?.message ?? "Failed to load");
        })
        .catch(() => setError("Failed to load"))
        .finally(() => setLoading(false));
    });
  }, [params]);

  async function decide(decision: "accepted" | "rejected") {
    if (!id) return;
    const reason = decision === "rejected" ? prompt("Reason for rejection?") ?? "" : undefined;
    await fetch(`/api/admin/projects/${id}/handover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reason }),
    });
    const r = await fetch(`/api/admin/projects/${id}`);
    const json = await r.json();
    if (json.success) setDetail(json.data);
  }

  async function addNote() {
    if (!id || !note.trim()) return;
    await fetch(`/api/admin/projects/${id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: note }),
    });
    setNote("");
    const r = await fetch(`/api/admin/projects/${id}`);
    const json = await r.json();
    if (json.success) setDetail(json.data);
  }

  async function handleDownloadPDF() {
    if (!id) return;
    setDownloading(true);
    try {
      const response = await fetch(`/api/projects/${id}/brief/pdf`, { cache: "no-store" });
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
      link.download = `brief-${safeTitle}-v${detail?.summary.briefVersion ?? 1}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      console.log("PDF downloaded successfully");
    } catch (error) {
      console.error("PDF download failed:", error);
      alert(error instanceof Error ? error.message : "Please try again in a moment.");
    } finally {
      setDownloading(false);
    }
  }

  if (loading) return <div className="p-6 text-slate-400">Loading…</div>;
  if (error) return <div className="p-6 text-rose-400">{error}</div>;
  if (!detail) return <div className="p-6 text-slate-400">Not found.</div>;

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      <Link href="/admin" className="text-sm text-violet-300 hover:underline">
        ← Back to queue
      </Link>
      <h1 className="text-2xl font-semibold text-white">{detail.summary.title}</h1>
      <p className="text-sm text-slate-400">{detail.summary.status}</p>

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
        <div className="flex gap-3">
          <button onClick={() => decide("accepted")} className="rounded-lg bg-emerald-600 px-4 py-2 text-white">
            Accept
          </button>
          <button onClick={() => decide("rejected")} className="rounded-lg bg-rose-600 px-4 py-2 text-white">
            Reject
          </button>
          {detail?.summary.briefVersion && (
            <button
              onClick={handleDownloadPDF}
              className="rounded-lg bg-violet-600 px-4 py-2 text-white"
            >
              Preview PDF
            </button>
          )}
        </div>
      </section>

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
          <button onClick={addNote} className="rounded-lg bg-violet-600 px-4 py-2 text-white">
            Add
          </button>
        </div>
      </section>
    </div>
  );
}
