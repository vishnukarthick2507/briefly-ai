import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

/** The admin area is open, so the header links back to the client side instead of offering a logout. */
export function AdminHeaderLink() {
  return (
    <Link
      href="/dashboard"
      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
    >
      Client workspace
      <ArrowUpRight className="size-4" aria-hidden />
    </Link>
  );
}
