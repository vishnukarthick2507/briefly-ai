import type { Metadata } from "next";
import { Suspense } from "react";
import { BriefView } from "@/components/brief/brief-view";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Project brief" };

export default function DemoBriefPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BriefView />
    </Suspense>
  );
}
