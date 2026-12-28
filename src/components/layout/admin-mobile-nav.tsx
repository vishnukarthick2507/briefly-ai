"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

const ADMIN_NAV_ITEMS = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Clients", href: "/admin/clients", icon: Users },
  { label: "Projects", href: "/admin/projects", icon: Folder },
  { label: "Developers", href: "/admin/developers", icon: Clipboard },
  { label: "Dev Portal", href: "/developer/login", icon: Code2 },
  { label: "Notifications", href: "/admin/notifications", icon: MessageCircle },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

export function AdminMobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Admin navigation"
      className="flex gap-2 overflow-x-auto rounded-xl border border-white/[0.06] bg-[#080a15]/95 p-2"
    >
      {ADMIN_NAV_ITEMS.map((item) => {
        const active =
          item.href === "/admin" ? pathname === "/admin" : pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition",
              active
                ? "bg-violet-500/[0.12] text-white"
                : "text-slate-400 hover:bg-white/[0.045] hover:text-white",
            )}
          >
            <item.icon className="size-3.5" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
