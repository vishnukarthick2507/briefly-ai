"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  RotateCcw,
  X,
} from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { NotificationBell } from "@/components/layout/notification-bell";
import { Button} from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { isDemoMode } from "@/lib/config";
import { useProjects } from "@/lib/providers/project-provider";
import { useAuthUser } from "@/lib/providers/use-auth-user";
import { authService } from "@/lib/services/auth-service";
import { PROJECT_STATUS_META, type Tone } from "@/lib/status";
import { cn, initials } from "@/lib/utils";
import type { Project } from "@/types";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "New project", href: "/projects/new", icon: PlusCircle },
];

const STATUS_DOT: Record<Tone, string> = {
  neutral: "bg-slate-400",
  violet: "bg-violet-400",
  green: "bg-emerald-400",
  amber: "bg-amber-400",
  rose: "bg-rose-400",
  sky: "bg-sky-400",
  slate: "bg-slate-500",
};

const SECTION_LABELS: Record<string, string> = {
  requirements: "Requirements",
  questions: "Questions",
  risks: "Risks & Gaps",
  review: "Review",
  brief: "Project Brief",
  activity: "Activity",
};

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href;
}

function getBreadcrumbs(
  pathname: string,
  project: Project | undefined,
): Array<{ label: string; href?: string }> {
  if (pathname === "/dashboard") return [{ label: "Dashboard" }];
  if (pathname === "/projects/new") {
    return [
      { label: "Projects", href: "/dashboard#projects" },
      { label: "New project" },
    ];
  }
  const match = pathname.match(/^\/projects\/([^/]+)(?:\/([^/]+))?/);
  if (match) {
    const [, projectId, section] = match;
    const base = `/projects/${projectId}`;
    const crumbs: Array<{ label: string; href?: string }> = [
      { label: "Projects", href: "/dashboard#projects" },
      { label: project?.title ?? "Project", href: section ? base : undefined },
    ];
    if (section) {
      crumbs.push({ label: SECTION_LABELS[section] ?? "Workspace" });
    }
    return crumbs;
  }
  return [{ label: "Workspace" }];
}

interface SidebarContentProps {
  pathname: string;
  projects: Project[];
  ready: boolean;
  showDemo: boolean;
  onNavigate?: () => void;
  onClose?: () => void;
  onClearRequest: () => void;
}

function SidebarContent({
  pathname,
  projects,
  ready,
  showDemo,
  onNavigate,
  onClose,
  onClearRequest,
}: SidebarContentProps) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-[72px] shrink-0 items-center justify-between px-5">
        <Logo onClick={onNavigate} />
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="size-5" aria-hidden />
          </button>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <p className="px-3 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
          Workspace
        </p>
        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-violet-500/[0.12] text-white ring-1 ring-inset ring-violet-400/20"
                    : "text-slate-400 hover:bg-white/[0.045] hover:text-white",
                )}
              >
                <Icon
                  className={cn("size-[18px]", active ? "text-violet-300" : "text-slate-500")}
                  aria-hidden
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-8 flex items-center justify-between px-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
            Recent projects
          </p>
          {projects.length > 0 ? (
            <Link
              href="/dashboard#projects"
              onClick={onNavigate}
              className="text-[11px] font-medium text-violet-300/80 transition hover:text-violet-200"
            >
              View all
            </Link>
          ) : null}
        </div>

        <div className="mt-2 space-y-0.5">
          {!ready ? (
            <div className="space-y-2 px-1 pt-1">
              {[0, 1, 2].map((item) => (
                <Skeleton key={item} className="h-9 w-full rounded-xl" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div className="mx-1 rounded-xl border border-dashed border-white/10 px-3 py-4 text-xs leading-5 text-slate-500">
              No projects yet.{" "}
              <Link
                href="/projects/new"
                onClick={onNavigate}
                className="font-medium text-violet-300 hover:text-violet-200"
              >
                Start one
              </Link>
              .
            </div>
          ) : (
            projects.slice(0, 6).map((project) => {
              const active =
                pathname === `/projects/${project.id}` ||
                pathname.startsWith(`/projects/${project.id}/`);
              const meta = PROJECT_STATUS_META[project.status];
              return (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] transition",
                    active
                      ? "bg-white/[0.065] text-white"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200",
                  )}
                >
                  <span
                    className={cn("size-1.5 shrink-0 rounded-full", STATUS_DOT[meta.tone])}
                    aria-hidden
                  />
                  <span className="truncate">{project.title}</span>
                </Link>
              );
            })
          )}
        </div>
      </div>

      {showDemo ? (
        <div className="shrink-0 border-t border-white/[0.06] p-4">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <Info className="size-3.5 text-violet-300" aria-hidden />
              Local demo workspace
            </div>
            <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
              Projects, answers, and briefs stay in this browser. Nothing is sent to a server.
            </p>
            <button
              type="button"
              onClick={onClearRequest}
              className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 transition hover:text-rose-300"
            >
              <RotateCcw className="size-3" aria-hidden />
              Clear demo data
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthUser();
  const demo = isDemoMode;
  const isGuest = !demo && (!user || user.isAnonymous === true);
  const { toast } = useToast();
  const { projects, ready, loadError, reload, clearWorkspace } = useProjects();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const projectMatch = pathname.match(/^\/projects\/([^/]+)/);
  const currentProject = projectMatch
    ? projects.find((project) => project.id === projectMatch[1])
    : undefined;
  const breadcrumbs = getBreadcrumbs(pathname, currentProject);

  async function handleClearWorkspace() {
    setClearing(true);
    try {
      await clearWorkspace();
      setClearOpen(false);
      setMobileOpen(false);
      toast({
        title: "Demo workspace cleared",
        description: "All local projects were removed from this browser. You can restore the demo projects from the dashboard.",
        variant: "success",
      });
      router.push("/dashboard");
    } catch (error) {
      toast({
        title: "Could not clear the workspace",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setClearing(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      if (demo) {
        await authService.signOut();
        router.push("/");
      } else {
        await authService.signOut();
        // Full navigation clears all client state after the server session ends.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      }
    } catch {
      toast({
        title: "Sign out failed",
        description: "Please try again.",
        variant: "error",
      });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#060711] text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] border-r border-white/[0.06] bg-[#080a15]/95 print:hidden lg:block">
        <SidebarContent
          pathname={pathname}
          projects={projects}
          ready={ready}
          showDemo={demo}
          onClearRequest={() => setClearOpen(true)}
        />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm"
          />
          <aside className="relative z-10 h-full w-[286px] max-w-[86vw] border-r border-white/[0.08] bg-[#080a15] shadow-[24px_0_80px_-20px_rgba(0,0,0,0.9)]">
            <SidebarContent
              pathname={pathname}
              projects={projects}
              ready={ready}
              showDemo={demo}
              onNavigate={() => setMobileOpen(false)}
              onClose={() => setMobileOpen(false)}
              onClearRequest={() => {
                setMobileOpen(false);
                setClearOpen(true);
              }}
            />
          </aside>
        </div>
      ) : null}

      <div className="app-main flex min-h-screen flex-col lg:pl-[268px]">
        <header className="app-topbar sticky top-0 z-30 flex h-[68px] shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#060711]/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-xl border border-white/10 bg-white/[0.035] p-2.5 text-slate-300 transition hover:bg-white/[0.08] hover:text-white lg:hidden"
            >
              <Menu className="size-5" aria-hidden />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              {breadcrumbs.map((crumb, index) => {
                const last = index === breadcrumbs.length - 1;
                return (
                  <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                    {index > 0 ? (
                      <ChevronRight className="size-3.5 shrink-0 text-slate-600" aria-hidden />
                    ) : null}
                    {crumb.href && !last ? (
                      <Link
                        href={crumb.href}
                        className="hidden max-w-[180px] truncate rounded text-slate-500 transition hover:text-slate-200 sm:block"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span
                        className={cn(
                          "truncate",
                          last ? "max-w-[170px] font-medium text-slate-100 sm:max-w-[320px]" : "hidden max-w-[180px] text-slate-500 sm:block",
                        )}
                        aria-current={last ? "page" : undefined}
                      >
                        {crumb.label}
                      </span>
                    )}
                  </span>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <NotificationBell />
            {demo ? (
              <span className="hidden items-center gap-1.5 rounded-full border border-violet-400/20 bg-violet-500/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-violet-200 md:inline-flex">
                <span className="size-1.5 rounded-full bg-violet-400" aria-hidden />
                Demo data
              </span>
            ) : null}
            {isGuest ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/80 to-indigo-600/80 text-xs font-semibold text-white ring-1 ring-inset ring-white/15">
                  {user ? initials(user.name) : "…"}
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block text-[13px] font-medium leading-tight text-slate-100">
                    Guest workspace
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-tight text-slate-500">
                    No account needed
                  </span>
                </span>
              </div>
            ) : (
            <details className="group relative">
              <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-xl p-1.5 pr-2 outline-none transition hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-violet-400/60 [&::-webkit-details-marker]:hidden">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/80 to-indigo-600/80 text-xs font-semibold text-white ring-1 ring-inset ring-white/15">
                  {user ? initials(user.name) : "…"}
                </span>
                <span className="hidden min-w-0 text-left sm:block">
                  <span className="block max-w-[130px] truncate text-[13px] font-medium leading-tight text-slate-100">
                    {user?.name ?? "Account"}
                  </span>
                  <span className="mt-0.5 block max-w-[130px] truncate text-[11px] leading-tight text-slate-500">
                    {user?.email ?? "Loading session…"}
                  </span>
                </span>
                <ChevronDown
                  className="hidden size-4 text-slate-500 transition group-open:rotate-180 sm:block"
                  aria-hidden
                />
              </summary>
              <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-64 rounded-xl border border-white/10 bg-[#111426] p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.95)]">
                <div className="px-2.5 py-2">
                  <p className="truncate text-sm font-medium text-white">{user?.name ?? "Account"}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {user?.email ?? "Loading session…"}
                  </p>
                </div>
                <div className="my-1 h-px bg-white/[0.07]" />
                {user?.role === "admin" ? (
                  <Link
                    href="/admin"
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    Admin console
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    void handleSignOut();
                  }}
                  disabled={signingOut}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-60"
                >
                  <LogOut className="size-4 text-slate-500" aria-hidden />
                  {signingOut ? "Signing out…" : "Sign out"}
                  {demo ? (
                    <span className="ml-auto text-[10px] uppercase tracking-wider text-slate-600">
                      Demo
                    </span>
                  ) : null}
                </button>
              </div>
            </details>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1480px]">
            {loadError ? (
              <div
                role="alert"
                className="mb-6 flex flex-col gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/[0.08] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-rose-100">
                    The local workspace could not be loaded
                  </p>
                  <p className="mt-1 text-xs leading-5 text-rose-200/70">{loadError}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void reload();
                  }}
                >
                  Try again
                </Button>
              </div>
            ) : null}
            {children}
          </div>
        </main>
      </div>

      {demo ? (
        <ConfirmDialog
          open={clearOpen}
          onOpenChange={setClearOpen}
          title="Clear the demo workspace?"
          description="This removes every project from this browser, including seeded demo projects and anything you created. The database is not touched because this demo has no backend connection. You can restore the demo projects afterwards."
          confirmLabel="Clear demo data"
          tone="danger"
          loading={clearing}
          onConfirm={handleClearWorkspace}
        />
      ) : null}
    </div>
  );
}
