"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export function AdminProfileDropdown() {
  const router = useRouter();
  const [showProfile, setShowProfile] = useState(false);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } catch {
      // Navigation still clears the admin screen if the request fails.
    }
    router.push("/admin/login");
  };

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={() => setShowProfile(!showProfile)}
        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-slate-300 hover:text-white transition focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2"
        aria-haspopup="true"
        aria-label="Admin profile"
      >
        <span className="font-medium">Admin</span>
        <svg
          className="size-4 pointing-none"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 9L12 15L18 9" />
        </svg>
      </button>

      {showProfile && (
        <div
          className="absolute right-0 mt-2 w-48 rounded-md border border-white/[0.06] bg-[#080a15]/95 shadow-lg p-3 origin-top-right z-50"
          role="menu"
          aria-label="Admin profile menu"
        >
          <Link
            href="/admin/settings"
            className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-slate-400 hover:bg-white/[0.045] transition hover:text-white"
          >
            Settings
          </Link>
          <div className="h-px w-full my-3 bg-white/[0.06]"></div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-rose-400 hover:text-rose-300 transition"
          >
            <LogOut className="size-4" aria-hidden />Logout
          </button>
        </div>
      )}
    </div>
  );
}