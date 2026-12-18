import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { buttonStyles } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#060711] text-slate-100">
      <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 opacity-70" />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[-14rem] size-[36rem] max-w-[120vw] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[120px]"
      />
      <header className="relative mx-auto flex h-[72px] w-full max-w-6xl items-center px-5 sm:px-8">
        <Logo />
      </header>
      <main className="relative flex flex-1 items-center justify-center px-5 py-16 sm:px-8">
        <div className="w-full max-w-xl rounded-3xl border border-white/[0.08] bg-[#0c0d20]/90 p-8 text-center shadow-[0_40px_100px_-40px_rgba(0,0,0,0.9)] backdrop-blur sm:p-12">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-violet-400/25 bg-violet-500/10 text-violet-200">
            <Compass className="size-5" aria-hidden />
          </span>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">
            Error 404
          </p>
          <h1 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.035em] text-white">
            This page is not in the brief.
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-slate-400">
            The route may have moved, or the link may be out of date. Return to the workspace
            to continue with your projects, questions, and briefs.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/dashboard" className={buttonStyles("primary", "md")}>
              <ArrowLeft className="size-4" aria-hidden />
              Back to dashboard
            </Link>
            <Link href="/" className={buttonStyles("secondary", "md")}>
              Go to the homepage
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
