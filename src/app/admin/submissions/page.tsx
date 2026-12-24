"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface AdminSubmissionSummary {
  id: string;
  title: string;
  status: string;
  ownerName: string;
  ownerEmail: string;
  updatedAt: string;
}

export default function AdminSubmissionsPage() {
  const [submissions, setSubmissions] = useState<AdminSubmissionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/projects", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json?.error?.message ?? "Could not load submissions.");
        const all = json.data as AdminSubmissionSummary[];
        // Filter to submissions awaiting review
        const awaiting = all.filter(
          (p) => p.status === "submitted_for_review" || p.status === "awaiting_client_review",
        );
        setSubmissions(awaiting);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load submissions."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">Submissions</h1>
          <p className="text-sm text-slate-400">Review incoming client submissions and make decisions.</p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/admin/projects" className="text-violet-300 hover:underline">
            All projects
          </Link>
          <Link href="/admin" className="text-violet-300 hover:underline">
            Dashboard
          </Link>
        </div>
      </div>

      {loading ? <p className="text-slate-400">Loading…</p> : null}
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      ) : null}

      {!loading && !error ? (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="min-w-full text-sm">
            <thead className="bg-white/5 text-slate-300">
              <tr>
                <th className="p-3 text-left">Submission</th>
                <th className="p-3 text-left">Client</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-left">Updated</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((submission) => (
                <tr key={submission.id} className="border-t border-white/5">
                  <td className="p-3">
                    <Link href={`/admin/submissions/${submission.id}`} className="text-violet-300 hover:underline">
                      {submission.title}
                    </Link>
                  </td>
                  <td className="p-3 text-slate-300">{submission.ownerName}</td>
                  <td className="p-3 text-slate-400">{submission.status}</td>
                  <td className="p-3 text-slate-400">
                    {submission.updatedAt ? new Date(submission.updatedAt).toLocaleDateString() : "—"}
                  </td>
                </tr>
              ))}
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-500">
                    No submissions awaiting review.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}