"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Code2,
  FolderKanban,
  Users,
} from "lucide-react";
import { countAdminProjects } from "@/lib/admin-dashboard";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PROJECT_STATUS_META } from "@/lib/status";
import { formatDate } from "@/lib/utils";
import type { ProjectStatus } from "@/types";

interface AdminProjectRow {
  id?: string;
  title?: string | null;
  status?: string | null;
  clientName?: string | null;
  assignedDeveloperId?: string | null;
  assignedDeveloperName?: string | null;
  updatedAt?: string | null;
  createdAt?: string | null;
}

interface RecentProject {
  id: string;
  title: string;
  status: ProjectStatus;
  clientName: string;
  assignedDeveloperName: string | null;
  date: string | null;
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
        const [clientResp, projectResp] = await Promise.all([
          fetch("/api/admin/clients?pageSize=1").then((r) => r.json() as Promise<AdminClientResponse>),
          fetch("/api/admin/projects").then((r) => r.json() as Promise<AdminProjectResponse>),
        ]);
        if (cancelled) return;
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
            projects.slice(0, 8).map((p) => ({
              id: p.id ?? "",
              title: p.title ?? "Untitled",
              status: (p.status ?? "draft") as ProjectStatus,
              clientName: p.clientName ?? "Guest Client",
              assignedDeveloperName: p.assignedDeveloperName ?? null,
              date: p.updatedAt ?? p.createdAt ?? null,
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

  const cards = [
    { label: "Total Clients", value: stats.totalClients, icon: Users, color: "text-slate-200 border-white/10 bg-white/5" },
    { label: "Total Projects", value: stats.totalProjects, icon: FolderKanban, color: "text-violet-300 border-violet-400/20 bg-violet-500/10" },
    { label: "Awaiting Review", value: stats.projectsAwaitingReview, icon: Clock, color: "text-amber-300 border-amber-400/20 bg-amber-500/10" },
    { label: "In Progress", value: stats.projectsInProgress, icon: Code2, color: "text-sky-300 border-sky-400/20 bg-sky-500/10" },
    { label: "Completed", value: stats.projectsCompleted, icon: CheckCircle2, color: "text-emerald-300 border-emerald-400/20 bg-emerald-500/10" },
    { label: "Unassigned", value: stats.projectsUnassigned, icon: Users, color: "text-rose-300 border-rose-400/20 bg-rose-500/10" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-300">
            Admin Command Center
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Submissions &amp; Team Handovers
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/projects"
            className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
          >
            All projects
          </Link>
          <Link
            href="/developer/login"
            className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
          >
            Developer Portal (Team 1 / Team 2) ↗
          </Link>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Card key={card.label} className="p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {card.label}
              </p>
              <span className={`flex size-8 items-center justify-center rounded-lg border ${card.color}`}>
                <card.icon className="size-4" aria-hidden />
              </span>
            </div>
            <p className="mt-3 text-3xl font-semibold text-white">{card.value}</p>
          </Card>
        ))}
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Recent Projects</h2>
            <p className="text-xs text-slate-400">Click any project to review requirements, accept, assign a team, and chat.</p>
          </div>
          <Link href="/admin/projects" className="text-xs text-violet-300 hover:underline">
            View all →
          </Link>
        </div>

        {recentProjects.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No projects submitted yet.</p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {recentProjects.map((p) => {
              const meta = PROJECT_STATUS_META[p.status] ?? { label: p.status, tone: "neutral" as const };
              return (
                <Link
                  key={p.id}
                  href={`/admin/projects/${p.id}`}
                  className="group flex flex-wrap items-center justify-between gap-3 py-3 transition hover:bg-white/[0.02] -mx-2 px-2 rounded-lg"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white group-hover:text-violet-200">
                      {p.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {p.clientName}
                      {p.assignedDeveloperName ? ` · Assigned to ${p.assignedDeveloperName}` : " · Unassigned"}
                      {p.date ? ` · ${formatDate(p.date)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={meta.tone} dot>{meta.label}</Badge>
                    <ArrowUpRight className="size-4 text-slate-500 group-hover:text-violet-300" aria-hidden />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
