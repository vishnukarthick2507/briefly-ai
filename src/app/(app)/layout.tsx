import { Suspense, type ReactNode } from "react";
import { AppLoading } from "@/components/layout/app-loading";
import { AppShell } from "@/components/layout/app-shell";
import { ProjectProvider } from "@/lib/providers/project-provider";

export default function AppGroupLayout({ children }: { children: ReactNode }) {
  return (
    <ProjectProvider>
      <Suspense fallback={<AppLoading />}>
        <AppShell>{children}</AppShell>
      </Suspense>
    </ProjectProvider>
  );
}
