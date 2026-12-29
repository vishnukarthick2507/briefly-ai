import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirementsView } from "@/components/requirements/requirements-view";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Requirements" };

export default function DemoRequirementsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirementsView />
    </Suspense>
  );
}
