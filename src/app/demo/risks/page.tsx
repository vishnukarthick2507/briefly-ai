import type { Metadata } from "next";
import { Suspense } from "react";
import { RisksView } from "@/components/risks/risks-view";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Risks & gaps" };

export default function DemoRisksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RisksView />
    </Suspense>
  );
}
