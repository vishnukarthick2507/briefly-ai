"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  FolderKanban,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PROJECT_STATUS_META } from "@/lib/status";
import { formatDate } from "@/lib/utils";
import type { ProjectStatus } from "@/types";

interface DeveloperProfile {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface AssignedProjectCard {
  id: string;
  title: string;
  description: string;
  industry: string;
  status: ProjectStatus;
  assignedAt: string | null;
  submittedBriefVersion: number | null;
  clientName: string;
  clientEmail: string;
  requirements: Array<{ id: string }>;
  briefs: Array<{ version: number }>;
}

export default function DeveloperDashboardPage() {
  const router = useRouter();
  const [developer, setDeveloper] = useState<DeveloperProfile | null>(null);
  const [projects, setProjects] = useState<AssignedProjectCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);

  async function loadDashboard() {
    setError(null);
    try {
      const res = await fetch("/api/developer/projects", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setUnauthenticated(true);
        setLoading(false);
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? "Could not load assigned projects.");
      }
      setDeveloper(json.data.developer as DeveloperProfile);
      setProjects((json.data.projects ?? []) as AssignedProjectCard[]);
      setUnauthenticated(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load assigned projects.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const first = window.setTimeout(() => void loadDashboard(), 0);
    return () => window.clearTimeout(first);
  }, []);

  async function handleSignOut() {
    setSwitching(true);
    try {
      await fetch("/api/developer/session", { method: "DELETE" });
      router.push("/developer/teams");
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060711]">
        <div className="flex items-center gap-3 text-slate-400">
          <Loader2 className="size-5 animate-spin text-violet-400" aria-hidden />
          Loading developer workspace…
        </div>
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060711] p-6">
        <Card className="max-w-md p-6 text-center space-y-4">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-500/10">
            <ShieldAlert className="size-6 text-amber-300" aria-hidden />
          </div>
          <h1 className="text-xl font-semibold text-white">Choose a developer team</h1>
          <p className="text-sm text-slate-400">
            Pick a team to see the projects assigned to it. No password is needed.
          </p>
          <Link
            href="/developer/teams"
            className="inline-flex w-full items-center justify-center rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
          >
            See the teams
          </Link>
        </Card>
      </div>
    );
  }

  const stats = [
    {
      label: "Assigned projects",
      value: projects.length,
      icon: FolderKanban,
      color: "text-violet-300 border-violet-400/20 bg-violet-500/10",
    },
    {
      label: "Ready / Accepted",
      value: projects.filter((p) => p.status === "accepted").length,
      icon: CheckCircle2,
      color: "text-emerald-300 border-emerald-400/20 bg-emerald-500/10",
    },
    {
      label: "In development",
      value: projects.filter((p) => p.status === "in_development").length,
      icon: Code2,
      color: "text-sky-300 border-sky-400/20 bg-sky-500/10",
    },
    {
      label: "Completed",
      value: projects.filter((p) => p.status === "completed").length,
      icon: Clock,
      color: "text-amber-300 border-amber-400/20 bg-amber-500/10",
    },
  ];

  return (
    <div className="min-h-screen bg-[#060711] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#060711]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-4">
            <Logo />
            <span className="hidden h-5 w-px bg-white/10 sm:block" aria-hidden />
            <Badge tone="green" dot>
              {developer?.name || "Developer"} · Developer Portal
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadDashboard()}
              leftIcon={<RefreshCw className="size-3.5" aria-hidden />}
            >
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={switching}
              onClick={() => void handleSignOut()}
              leftIcon={<LogOut className="size-3.5" aria-hidden />}
            >
              Switch team
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-400/15 bg-[#0a0f1a] p-6 sm:p-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-32 size-80 rounded-full bg-emerald-500/15 blur-[90px]"
          />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300">
                <Users className="size-3.5" aria-hidden />
                Isolated Team Workspace
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                {developer?.name || "Developer"} Dashboard
              </h1>
              <p className="mt-2 text-sm text-slate-400">
                Signed in as <span className="font-mono text-slate-200">{developer?.email}</span>.
                You only see projects explicitly assigned to your team.
              </p>
            </div>
            <div className="flex gap-3 text-sm">
              <Link href="/admin" className="text-violet-300 transition hover:text-violet-200">
                Admin console →
              </Link>
            </div>
          </div>
        </section>

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3.5 text-sm text-rose-100"
          >
            {error}
          </div>
        ) : null}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <Card key={stat.label} className="p-5">
              <div className="flex items-start justify-between">
                <p className="text-xs font-medium text-slate-400">{stat.label}</p>
                <span className={`flex size-8 items-center justify-center rounded-lg border ${stat.color}`}>
                  <stat.icon className="size-4" aria-hidden />
                </span>
              </div>
              <p className="mt-3 text-3xl font-semibold text-white">{stat.value}</p>
            </Card>
          ))}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Assigned projects</h2>
            <span className="text-xs text-slate-500">
              {projects.length} {projects.length === 1 ? "project" : "projects"}
            </span>
          </div>

          {projects.length === 0 ? (
            <Card className="p-10 text-center">
              <FolderKanban className="mx-auto size-10 text-slate-600" aria-hidden />
              <h3 className="mt-3 text-base font-medium text-white">No projects assigned yet</h3>
              <p className="mt-1 text-sm text-slate-400">
                When an admin accepts a submission and assigns it to {developer?.name || "your team"},
                it will appear here automatically.
              </p>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {projects.map((project) => {
                const meta = PROJECT_STATUS_META[project.status] ?? {
                  label: project.status,
                  tone: "neutral" as const,
                };
                const briefVersion = project.briefs[0]?.version ?? project.submittedBriefVersion;
                return (
                  <Link
                    key={project.id}
                    href={`/developer/projects/${project.id}`}
                    className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0b0f1c] p-5 transition hover:-translate-y-0.5 hover:border-emerald-400/30 hover:bg-[#0e1424]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <Badge tone={meta.tone} dot>
                          {meta.label}
                        </Badge>
                        <ArrowUpRight
                          className="size-4 text-slate-500 transition group-hover:text-emerald-300"
                          aria-hidden
                        />
                      </div>
                      <h3 className="mt-3 text-lg font-semibold text-white">{project.title}</h3>
                      <p className="mt-1.5 line-clamp-2 text-sm text-slate-400">
                        {project.description}
                      </p>
                    </div>

                    <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4 text-xs">
                      <div>
                        <p className="text-slate-500">Client</p>
                        <p className="mt-0.5 truncate font-medium text-slate-200">
                          {project.clientName}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Requirements</p>
                        <p className="mt-0.5 font-medium text-slate-200">
                          {project.requirements.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Brief PDF</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-violet-300">
                          <FileText className="size-3" aria-hidden />
                          {briefVersion ? `v${briefVersion}` : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 text-[11px] text-slate-500">
                      Assigned {project.assignedAt ? formatDate(project.assignedAt) : "recently"} ·{" "}
                      {project.industry}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
