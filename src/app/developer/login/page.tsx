"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Code2, Loader2, Lock, ShieldCheck, Users } from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function DeveloperLoginPage() {
  const router = useRouter();
  const [signingInTeam, setSigningInTeam] = useState<"team1" | "team2" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submittingPassword, setSubmittingPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signInAsDemoTeam(team: "team1" | "team2") {
    if (signingInTeam || submittingPassword) return;
    setError(null);
    setSigningInTeam(team);
    try {
      const res = await fetch("/api/developer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? "Could not sign in as the selected team.");
      }
      router.push("/developer");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in. Please try again.");
      setSigningInTeam(null);
    }
  }

  async function signInWithPassword(e: React.FormEvent) {
    e.preventDefault();
    if (signingInTeam || submittingPassword) return;
    setError(null);
    setSubmittingPassword(true);
    try {
      const res = await fetch("/api/developer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? "Email or password is incorrect.");
      }
      router.push("/developer");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in. Please try again.");
      setSubmittingPassword(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#060711] text-slate-100">
      <div aria-hidden className="dot-grid pointer-events-none fixed inset-0 opacity-20" />
      <div
        aria-hidden
        className="pointer-events-none fixed -top-40 right-1/4 size-[32rem] rounded-full bg-violet-600/15 blur-[120px]"
      />
      <div
        aria-hidden
        className="pointer-events-none fixed bottom-0 left-1/4 size-[28rem] rounded-full bg-emerald-600/10 blur-[120px]"
      />

      <header className="relative mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Logo />
        <div className="flex items-center gap-3 text-sm">
          <Link href="/dashboard" className="text-slate-400 transition hover:text-white">
            Client workspace
          </Link>
          <span className="text-slate-700">/</span>
          <Link href="/admin" className="text-violet-300 transition hover:text-violet-200">
            Admin console
          </Link>
        </div>
      </header>

      <main className="relative mx-auto flex max-w-5xl flex-col gap-8 px-6 pb-16 pt-6 lg:flex-row lg:items-start lg:gap-10">
        <div className="flex-1 space-y-6">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-200">
              <Code2 className="size-3.5" aria-hidden />
              Developer Portal
            </span>
            <h1 className="mt-4 text-balance text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">
              Sign in to your team workspace
            </h1>
            <p className="mt-3 max-w-lg text-[15px] leading-7 text-slate-400">
              Access only the projects assigned to your developer team — complete requirements,
              live PDF previews, client conversations, and internal admin notes.
            </p>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3.5 text-sm text-rose-100"
            >
              {error}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                {
                  key: "team1" as const,
                  name: "Team 1",
                  email: "team1@briefly-ai.demo",
                  desc: "Primary full-stack delivery team workspace.",
                  accent: "from-violet-500/20 to-indigo-500/10 border-violet-400/25",
                  iconColor: "text-violet-300",
                },
                {
                  key: "team2" as const,
                  name: "Team 2",
                  email: "team2@briefly-ai.demo",
                  desc: "Secondary product engineering team workspace.",
                  accent: "from-emerald-500/20 to-teal-500/10 border-emerald-400/25",
                  iconColor: "text-emerald-300",
                },
              ]
            ).map((team) => {
              const loading = signingInTeam === team.key;
              return (
                <button
                  key={team.key}
                  type="button"
                  disabled={Boolean(signingInTeam) || submittingPassword}
                  onClick={() => void signInAsDemoTeam(team.key)}
                  className={`group flex flex-col justify-between rounded-2xl border bg-gradient-to-br p-5 text-left transition hover:-translate-y-0.5 hover:shadow-xl disabled:opacity-60 ${team.accent}`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex size-10 items-center justify-center rounded-xl border border-white/10 bg-black/25">
                        <Users className={`size-5 ${team.iconColor}`} aria-hidden />
                      </span>
                      {loading ? (
                        <Loader2 className="size-4 animate-spin text-white" aria-hidden />
                      ) : (
                        <ArrowRight className="size-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-white" aria-hidden />
                      )}
                    </div>
                    <h2 className="mt-4 text-lg font-semibold text-white">{team.name}</h2>
                    <p className="mt-1 text-xs font-mono text-slate-300/80">{team.email}</p>
                    <p className="mt-2 text-xs leading-5 text-slate-300/80">{team.desc}</p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    {loading ? "Signing in…" : `Enter ${team.name} dashboard`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 text-xs leading-5 text-slate-400">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden />
            <p>
              Team 1 and Team 2 are real Supabase Auth developer accounts with isolated project
              permissions. One-click demo access creates a genuine server-verified session without
              exposing passwords or service keys.
            </p>
          </div>
        </div>

        <Card className="w-full p-6 lg:w-[360px]">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Lock className="size-4 text-violet-300" aria-hidden />
            Developer email sign-in
          </div>
          <p className="mt-1.5 text-xs leading-5 text-slate-400">
            For custom developer accounts with password credentials.
          </p>

          <form onSubmit={(e) => void signInWithPassword(e)} className="mt-5 space-y-4">
            <div>
              <label htmlFor="dev-email" className="block text-xs font-medium text-slate-300">
                Email address
              </label>
              <input
                id="dev-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="developer@company.com"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/50 focus:outline-none focus:ring-2 focus:ring-violet-400/20"
              />
            </div>
            <div>
              <label htmlFor="dev-password" className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <input
                id="dev-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/50 focus:outline-none focus:ring-2 focus:ring-violet-400/20"
              />
            </div>
            <Button
              type="submit"
              className="w-full"
              loading={submittingPassword}
              disabled={Boolean(signingInTeam)}
            >
              Sign in with email
            </Button>
          </form>
        </Card>
      </main>
    </div>
  );
}
