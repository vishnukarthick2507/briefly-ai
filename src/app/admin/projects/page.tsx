"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface AdminProjectSummary {
  id: string;
  title: string;
  status: string;
  ownerName: string;
  ownerEmail: string;
  assignedDeveloperName: string | null;
  updatedAt: string;
}

export default function AdminProjectsPage() {
  const [projects, setProjects] = useState<AdminProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/projects", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json?.error?.message ?? "Could not load projects.");
        setProjects(json.data as AdminProjectSummary[]);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load projects."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">Projects</h1>
          <p className="text-sm text-slate-400">Review client projects, assign a developer and update status.</p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/admin" className="text-violet-300 hover:underline">
            Review queue
          </Link>
          <Link href="/admin/clients" className="text-violet-300 hover:underline">
            Clients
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
                <th className="p-3 text-left">Project</th>
                <th className="p-3 text-left">Client</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-left">Developer</th>
                <th className="p-3 text-left">Updated</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.id} className="border-t border-white/5">
                  <td className="p-3">
                    <Link href={`/admin/projects/${project.id}`} className="text-violet-300 hover:underline">
                      {project.title}
                    </Link>
                  </td>
                  <td className="p-3 text-slate-300">{project.ownerName}</td>
                  <td className="p-3 text-slate-400">{project.status}</td>
                  <td className="p-3 text-slate-400">{project.assignedDeveloperName ?? "Unassigned"}</td>
                  <td className="p-3 text-slate-400">
                    {project.updatedAt ? new Date(project.updatedAt).toLocaleDateString() : "—"}
                  </td>
                </tr>
              ))}
              {projects.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500">
                    No projects yet.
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
