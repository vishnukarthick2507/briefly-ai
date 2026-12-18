import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your Briefly AI workspace: projects, open questions, and generated briefs.",
};

export default function DashboardPage() {
  return <DashboardView />;
}
