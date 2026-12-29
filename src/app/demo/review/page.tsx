import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewView } from "@/components/review/review-view";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Requirement review" };

export default function DemoReviewPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReviewView />
    </Suspense>
  );
}
