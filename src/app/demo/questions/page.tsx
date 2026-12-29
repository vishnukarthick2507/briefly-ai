import type { Metadata } from "next";
import { Suspense } from "react";
import { QuestionsView } from "@/components/questions/questions-view";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Clarification questions" };

export default function DemoQuestionsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <QuestionsView />
    </Suspense>
  );
}
