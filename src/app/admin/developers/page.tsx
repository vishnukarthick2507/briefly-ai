"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface DeveloperProfile {
  id: string;
  name: string;
  email: string;
  role: "client" | "developer" | "admin";
}

interface AssignedProject {
  id: string;
  title: string;
  status: string;
}

interface DeveloperSummary {
  id: string;
  name: string;
  email: string;
  role: "client" | "developer" | "admin";
  workload: number;
  assignedProjects: AssignedProject[];
}

export default function AdminDevelopersPage() {
  const [developers, setDevelopers] = useState<DeveloperSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setError(null);
      try {
        let devRes = await fetch("/api/admin/users?role=developer", { cache: "no-store" });
        let initialDevJson = await devRes.json();
        const existingEmails = new Set(
          ((initialDevJson.data ?? []) as DeveloperProfile[]).map((d) => d.email.toLowerCase()),
        );
        const missingDemoTeam = Array.from({ length: 10 }, (_, i) => `team${i + 1}@briefly-ai.demo`).some(
          (email) => !existingEmails.has(email),
        );
        if (devRes.ok && initialDevJson.success && missingDemoTeam) {
          const setupRes = await fetch("/api/admin/developer-teams/setup", { method: "POST" });
          if (!setupRes.ok) {
            const setupJson = await setupRes.json().catch(() => null);
            throw new Error(setupJson?.error?.message ?? "Could not create demo developer teams.");
          }
          devRes = await fetch("/api/admin/users?role=developer", { cache: "no-store" });
          initialDevJson = await devRes.json();
        }
        const projRes = await fetch("/api/admin/projects", { cache: "no-store" });
        const devJson = initialDevJson;
        const projJson = await projRes.json();
        if (!devRes.ok || !devJson.success) {
          throw new Error(devJson?.error?.message ?? "Could not load developers.");
        }
        if (!projRes.ok || !projJson.success) {
          throw new Error(projJson?.error?.message ?? "Could not load projects.");
        }
        const devRows = (devJson.data ?? []) as DeveloperProfile[];
        const projRows = (projJson.data ?? []) as Array<{
          id: string;
          title: string;
          status: string;
          assignedDeveloperId: string | null;
        }>;

        const byDeveloper = new Map<string, AssignedProject[]>();
        for (const p of projRows) {
          if (p.assignedDeveloperId) {
            const list = byDeveloper.get(p.assignedDeveloperId) ?? [];
            list.push({ id: p.id, title: p.title, status: p.status });
            byDeveloper.set(p.assignedDeveloperId, list);
          }
        }

        const summaries: DeveloperSummary[] = devRows
          .map((dev) => {
            const assigned = byDeveloper.get(dev.id) ?? [];
            return {
              id: dev.id,
              name: dev.name || dev.email.split("@")[0],
              email: dev.email,
              role: dev.role,
              workload: assigned.length,
              assignedProjects: assigned,
            };
          })
          .sort((a, b) => {
            const ma = /^Team\s+(\d+)$/i.exec(a.name.trim());
            const mb = /^Team\s+(\d+)$/i.exec(b.name.trim());
            if (ma && mb) return Number(ma[1]) - Number(mb[1]);
            if (ma) return -1;
            if (mb) return 1;
            return a.name.localeCompare(b.name);
          });

        if (active) {
          setDevelopers(summaries);
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load developers.");
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="p-6 text-slate-400">Loading developers…</div>;
  }
  if (error) {
    return (
      <div className="p-6 text-rose-400" role="alert">
        {error}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">Developers</h1>
          <p className="text-sm text-slate-400">
            Manage developer profiles, workload and project assignments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link href="/admin" className="text-violet-300 hover:underline">
            Dashboard
          </Link>
          <Link href="/admin/projects" className="text-violet-300 hover:underline">
            Projects
          </Link>
          <Link href="/admin/registered-users" className="text-violet-300 hover:underline">
            Registered users
          </Link>
          <Link
            href="/developer/teams"
            className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
          >
            Open Developer Portal ↗
          </Link>
        </div>
      </div>

      {developers.length === 0 ? (
        <p className="p-6 text-center text-slate-500">No developers found.</p>
      ) : null}

      <div className="grid gap-6 sm:grid-cols-1 lg:grid-cols-2">
        {developers.map((dev) => (
          <section
            key={dev.id}
            className="rounded-xl border border-white/10 bg-[#0a0d15] p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-medium text-white">{dev.name || "—"}</h2>
                <p className="text-sm text-slate-300">{dev.email}</p>
                <p className="text-xs text-slate-400">Role: {dev.role}</p>
              </div>
              <span className="rounded-lg bg-violet-500/15 px-3 py-1 text-sm text-violet-200">
                {dev.workload} assigned project{dev.workload === 1 ? "" : "s"}
              </span>
            </div>

            <div className="mt-4">
              <h3 className="mb-2 text-sm font-medium text-slate-200">
                Assigned projects
              </h3>
              {dev.assignedProjects.length === 0 ? (
                <p className="text-sm text-slate-500">No projects assigned.</p>
              ) : (
                <ul className="space-y-2">
                  {dev.assignedProjects.map((project) => (
                    <li
                      key={project.id}
                      className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm"
                    >
                      <Link
                        href={`/admin/projects/${project.id}`}
                        className="text-violet-300 hover:underline"
                      >
                        {project.title}
                      </Link>
                      <span className="text-xs text-slate-400">{project.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
