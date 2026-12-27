import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectOverviewView } from "@/components/projects/project-overview-view";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Demo project" };

export default function DemoPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectOverviewView />
    </Suspense>
  );
}
