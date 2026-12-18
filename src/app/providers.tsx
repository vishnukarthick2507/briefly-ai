"use client";

import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { ProjectProvider } from "@/lib/providers/project-provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ProjectProvider>{children}</ProjectProvider>
    </ToastProvider>
  );
}
