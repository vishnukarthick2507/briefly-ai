"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { countAdminProjects } from "@/lib/admin-dashboard";
import type { ProjectStatus } from "@/types";

interface AdminProjectRow {
  id?: string;
  title?: string | null;
  status?: string | null;
  clientName?: string | null;
  assignedDeveloperId?: string | null;
}

interface RecentProject {
  id: string;
  title: string;
  status: string;
  clientName: string;
}

interface AdminProjectResponse {
  success: boolean;
  data?: AdminProjectRow[];
}

interface AdminClientResponse {
  success: boolean;
  data?: { clients?: unknown[]; total?: number };
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState({
    totalClients: 0,
    totalProjects: 0,
    projectsAwaitingReview: 0,
    projectsInProgress: 0,
    projectsCompleted: 0,
    projectsUnassigned: 0,
  });
  const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      try {
        const responses = await Promise.all([
          fetch("/api/admin/clients?pageSize=1").then((r) => r.json() as Promise<AdminClientResponse>),
          fetch("/api/admin/projects").then((r) => r.json() as Promise<AdminProjectResponse>),
        ]);
        if (cancelled) return;
        const [clientResp, projectResp] = responses;
        if (clientResp.success && projectResp.success) {
          const clients = clientResp.data?.clients ?? [];
          const projects = projectResp.data ?? [];
          const counts = countAdminProjects(
            projects.map((project) => ({
              status: (project.status ?? "draft") as ProjectStatus,
              assignedDeveloperId: project.assignedDeveloperId ?? null,
            })),
          );

          setStats({
            totalClients: clientResp.data?.total ?? clients.length,
            totalProjects: counts.total,
            projectsAwaitingReview: counts.pending,
            projectsInProgress: counts.inProgress,
            projectsCompleted: counts.completed,
            projectsUnassigned: counts.unassigned,
          });

          setRecentProjects(
            projects.slice(0, 5).map((p) => ({
              id: p.id ?? "",
              title: p.title ?? "Untitled",
              status: p.status ?? "draft",
              clientName: p.clientName ?? "Unknown",
            })),
          );
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          setError("Failed to load dashboard stats.");
        }
      }
    }

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">Total Clients</h3>
          <p className="text-3xl font-semibold text-white">{stats.totalClients}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">Total Projects</h3>
          <p className="text-3xl font-semibold text-white">{stats.totalProjects}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">Awaiting Review</h3>
          <p className="text-3xl font-semibold text-violet-400">{stats.projectsAwaitingReview}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">In Progress</h3>
          <p className="text-3xl font-semibold text-emerald-400">{stats.projectsInProgress}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">Completed</h3>
          <p className="text-3xl font-semibold text-emerald-400">{stats.projectsCompleted}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">Unassigned</h3>
          <p className="text-3xl font-semibold text-amber-400">{stats.projectsUnassigned}</p>
        </div>
      </div>

      {/* Registered Users summary */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Recently Registered</p>
            <h2 className="text-xl font-semibold text-white">{stats.totalClients} clients</h2>
          </div>
          <Link
            href="/admin/registered-users"
            className="text-violet-300 hover:underline text-sm"
          >
            View all
          </Link>
        </div>
      </div>

      {/* Recently Submitted section */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">Recently Submitted</h3>
          <p className="text-xs text-slate-500">{recentProjects.length} projects</p>
          <ul className="mt-2 text-sm text-slate-500 space-y-1 max-h-40 overflow-y-auto">
            {recentProjects.map((p) => (
              <li key={p.id}>
                {p.title} · {p.status} · {new Date().toLocaleDateString()}
              </li>
            ))}
          </ul>
        </div>
        {/* Empty state or future expansion */}
      </div>
    </div>
  );
}
