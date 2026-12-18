"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { Button, buttonStyles } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Briefly AI page error:", error.message);
  }, [error]);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#060711] text-slate-100">
      <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 opacity-60" />
      <header className="relative mx-auto flex h-[72px] w-full max-w-6xl items-center px-5 sm:px-8">
        <Logo />
      </header>
      <main className="relative flex flex-1 items-center justify-center px-5 py-16 sm:px-8">
        <div className="w-full max-w-xl rounded-3xl border border-rose-400/20 bg-[#0c0d20]/95 p-8 text-center shadow-[0_40px_100px_-40px_rgba(0,0,0,0.9)] sm:p-12">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-500/10 text-rose-200">
            <AlertTriangle className="size-5" aria-hidden />
          </span>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-rose-300/80">
            Something went wrong
          </p>
          <h1 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.035em] text-white">
            This screen could not be rendered.
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-slate-400">
            Your local demo data has not been changed by this error. Try the screen again, or
            return to the dashboard if the problem continues.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button onClick={reset} leftIcon={<RotateCcw className="size-4" aria-hidden />}>
              Try again
            </Button>
            <Link href="/dashboard" className={buttonStyles("secondary", "md")}>
              Back to dashboard
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
