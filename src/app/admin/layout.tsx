import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AdminMobileNav } from "@/components/layout/admin-mobile-nav";
import { AdminProfileDropdown } from "@/components/layout/admin-profile-dropdown";

export const instant = false;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <>{children}</>;
  }

  // Session checks must run per request, never during static prerendering.
  await connection();

  // /admin/login is the public entry point for the admin portal.
  // The proxy forwards the request path so this layout can skip its auth guard there.
  const pathname = (await headers()).get("x-pathname");
  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  let user: { id: string } | null = null;
  let allowed = false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    user = data.user;
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      allowed = profile?.role === "admin";
    }
  } catch {
    user = null;
    allowed = false;
  }

  // These redirects must stay outside try/catch. redirect() works by throwing
  // a Next.js control-flow error, which a catch block would swallow.
  if (!user) {
    // Unauthenticated: redirect to admin login, preserving the original path
    const next = pathname?.startsWith("/admin") ? pathname : "/admin";
    redirect(`/admin/login?next=${encodeURIComponent(next)}`);
  }
  if (!allowed) {
    // Authenticated but not admin: redirect to dashboard (client side)
    redirect("/dashboard");
  }

  return (
    <div className="relative min-h-screen bg-[#060711] text-slate-100">
      {/* Admin Sidebar (desktop only) */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col border-r border-white/[0.06] bg-[#080a15]/95">
        <AdminSidebar />
      </div>

      <div className="lg:ml-64 p-4 lg:p-6 flex-1 overflow-y-auto">
        <div className="mb-4 lg:hidden">
          <AdminMobileNav />
        </div>
        <div className="flex items-center justify-end mb-6 relative">
          <AdminProfileDropdown />
        </div>
        {children}
      </div>
    </div>
  );
}