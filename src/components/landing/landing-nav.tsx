"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { buttonStyles } from "@/components/ui/button";

const LINKS = [
  { label: "About", href: "#about" },
  { label: "How it works", href: "#workflow" },
  { label: "Capabilities", href: "#capabilities" },
  { label: "Why Briefly", href: "#benefits" },
  { label: "Traceability", href: "#traceability" },
];

export function LandingNav() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#060711]/80 backdrop-blur-xl">
      <nav
        aria-label="Landing navigation"
        className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8"
      >
        <Logo />

        <div className="hidden items-center gap-1 lg:flex">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3.5 py-2 text-[13px] font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            href="/demo"
            className="rounded-xl px-3.5 py-2 text-[13px] font-medium text-slate-300 transition hover:text-white"
          >
            Try Demo
          </Link>
          <Link href="/projects/new" className={buttonStyles("primary", "md")}>
            Start a project
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="rounded-xl border border-white/10 bg-white/[0.035] p-2.5 text-slate-300 transition hover:bg-white/[0.08] hover:text-white md:hidden"
        >
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </nav>

      {open ? (
        <div className="border-t border-white/[0.06] bg-[#080a15] px-5 py-4 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.9)] md:hidden">
          <div className="flex flex-col gap-1">
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-white/[0.06] pt-4">
            <Link
              href="/demo"
              onClick={() => setOpen(false)}
              className={buttonStyles("secondary", "md")}
            >
              Try Demo
            </Link>
            <Link
              href="/projects/new"
              onClick={() => setOpen(false)}
              className={buttonStyles("primary", "md")}
            >
              Start a project
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
