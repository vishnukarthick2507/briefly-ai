import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "subtle" | "interactive" | "highlight";
}

const VARIANTS: Record<NonNullable<CardProps["variant"]>, string> = {
  default: "border-white/[0.07] bg-[#0d1020]",
  subtle: "border-white/[0.06] bg-white/[0.025]",
  interactive:
    "border-white/[0.07] bg-[#0d1020] transition duration-300 hover:border-violet-400/25 hover:bg-[#101327] hover:shadow-[0_20px_50px_-30px_rgba(139,92,246,0.55)]",
  highlight:
    "border-violet-400/20 bg-gradient-to-br from-violet-500/[0.12] via-[#101327] to-[#0b0e1c]",
};

export function Card({ className, variant = "default", ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border shadow-[0_18px_50px_-35px_rgba(0,0,0,0.9)]",
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  action,
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-300/80">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-white sm:text-2xl">
          {title}
        </h2>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-400">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
