import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectOverviewView } from "@/components/projects/project-overview-view";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Project overview",
};

export default function ProjectOverviewPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectOverviewView />
    </Suspense>
  );
}
