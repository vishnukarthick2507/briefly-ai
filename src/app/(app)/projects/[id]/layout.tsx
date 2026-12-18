import { Suspense, type ReactNode } from "react";
import { ProjectWorkspaceLayout } from "@/components/projects/project-workspace-layout";
import { WorkspaceSkeleton } from "@/components/ui/skeleton";

export default function ProjectLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <ProjectWorkspaceLayout>{children}</ProjectWorkspaceLayout>
    </Suspense>
  );
}
