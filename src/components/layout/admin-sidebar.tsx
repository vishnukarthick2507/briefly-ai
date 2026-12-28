"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Users,
  Folder,
  Clipboard,
  MessageCircle,
  Settings,
  Code2,
} from "lucide-react";

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const ADMIN_NAV_ITEMS = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Clients", href: "/admin/clients", icon: Users },
  { label: "Registered Users", href: "/admin/registered-users", icon: Users },
  { label: "Submissions", href: "/admin/submissions", icon: Folder },
  { label: "Projects", href: "/admin/projects", icon: Folder },
  { label: "Developers", href: "/admin/developers", icon: Clipboard },
  { label: "Developer Portal", href: "/developer/login", icon: Code2 },
  { label: "Notifications", href: "/admin/notifications", icon: MessageCircle },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

export function AdminSidebar() {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <aside className="hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col w-64 border-r border-white/[0.06] bg-[#080a15]/95">
              <div className="flex h-[64px] items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <span className="text-xl font-semibold text-white">Briefly AI</span>
        </div>
      </div>

      <nav aria-label="Main navigation" className="space-y-1 px-4 py-3">
        {ADMIN_NAV_ITEMS.map((item) => {
          const active = isNavActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => router.refresh()}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-violet-500/[0.12] text-white ring-1 ring-inset ring-violet-400/20"
                  : "text-slate-400 hover:bg-white/[0.045] hover:text-white"
              )}
            >
              <item.icon className={cn("size-[18px]", active ? "text-violet-300" : "text-slate-500")} aria-hidden />
              <span className="font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-white/[0.06]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Activity</p>
        <p className="text-xs text-slate-500 mt-1">Manage projects and clients</p>
      </div>
    </aside>
  );
}