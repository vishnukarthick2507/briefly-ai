import { Suspense, type ReactNode } from "react";
import { DemoProjectProvider } from "@/lib/providers/demo-project-provider";
import { DemoWorkspaceLayout } from "@/components/projects/demo-workspace-layout";
import { WorkspaceSkeleton } from "@/components/ui/skeleton";

export default function DemoLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <DemoProjectProvider>
        <DemoWorkspaceLayout>{children}</DemoWorkspaceLayout>
      </DemoProjectProvider>
    </Suspense>
  );
}
