import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  href?: string;
  compact?: boolean;
  className?: string;
  markClassName?: string;
  onClick?: () => void;
}

export function Logo({
  href = "/",
  compact = false,
  className,
  markClassName,
  onClick,
}: LogoProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label="Briefly AI home"
      className={cn(
        "group inline-flex shrink-0 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70",
        className,
      )}
    >
      <span
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-violet-500 via-violet-600 to-indigo-600 ring-1 ring-inset ring-white/20",
          compact
            ? "size-6 rounded-lg"
            : "size-9 rounded-[11px] shadow-[0_8px_24px_-8px_rgba(139,92,246,0.85)]",
          markClassName,
        )}
        aria-hidden
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none">
          <path
            d="M6.5 7.5h8.5M6.5 12h6M6.5 16.5h3.5"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M17.4 4.2l.85 2.35 2.35.85-2.35.85-.85 2.35-.85-2.35-2.35-.85 2.35-.85.85-2.35z"
            fill="white"
            fillOpacity="0.95"
          />
        </svg>
      </span>
      {!compact ? (
        <span className="text-[19px] font-semibold leading-none tracking-[-0.025em] text-white">
          Briefly<span className="text-violet-300"> AI</span>
        </span>
      ) : null}
    </Link>
  );
}
