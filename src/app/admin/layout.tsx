import { Suspense } from "react";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AdminMobileNav } from "@/components/layout/admin-mobile-nav";
import { AdminProfileDropdown } from "@/components/layout/admin-profile-dropdown";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-[#060711] text-slate-100">
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col border-r border-white/[0.06] bg-[#080a15]/95">
        <Suspense fallback={<div className="h-full" />}>
          <AdminSidebar />
        </Suspense>
      </div>
      <div className="lg:ml-64 p-4 lg:p-6 flex-1 overflow-y-auto">
        <div className="mb-4 lg:hidden">
          <Suspense fallback={<div className="h-10" />}>
            <AdminMobileNav />
          </Suspense>
        </div>
        <div className="flex items-center justify-end mb-6 relative"><AdminProfileDropdown /></div>
        {children}
      </div>
    </div>
  );
}
