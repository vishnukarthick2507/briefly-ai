"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminProjectSummary } from "@/types";

export default function AdminDashboardPage() {
  const [projects, setProjects] = useState<AdminProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/projects?status=submitted_for_review")
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setProjects(json.data);
        else setError(json.error?.message ?? "Failed to load");
      })
      .catch(() => setError("Failed to load"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">Developer queue</h1>
          <p className="text-sm text-slate-400">Submitted projects awaiting review.</p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/admin/users" className="text-violet-300 hover:underline">
            Users and roles
          </Link>
          <Link href="/admin/notifications" className="text-violet-300 hover:underline">
            Email delivery
          </Link>
        </div>
      </div>
      {loading && <p className="text-slate-400">Loading…</p>}
      {error && <p className="text-rose-400">{error}</p>}
      {!loading && !error && (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="min-w-full text-sm">
            <thead className="bg-white/5 text-slate-300">
              <tr>
                <th className="p-3 text-left">Project</th>
                <th className="p-3 text-left">Owner</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-left">Submitted</th>
                <th className="p-3 text-left">Brief</th>
                <th className="p-3 text-left">Open clarifications</th>
                <th className="p-3 text-left"></th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-t border-white/5">
                  <td className="p-3 text-white">{p.title}</td>
                  <td className="p-3 text-slate-300">{p.ownerName}</td>
                  <td className="p-3 text-slate-300">{p.status}</td>
                  <td className="p-3 text-slate-300">{p.submittedAt ?? "—"}</td>
                  <td className="p-3 text-slate-300">v{p.briefVersion ?? "—"}</td>
                  <td className="p-3 text-slate-300">{p.openClarifications}</td>
                  <td className="p-3">
                    <Link href={`/admin/projects/${p.id}`} className="text-violet-300 hover:underline">
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
              {projects.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    No projects in the queue.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
