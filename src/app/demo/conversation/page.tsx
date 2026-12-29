import { Suspense } from "react";
import { ConversationView } from "@/components/projects/conversation-view";
import { DEMO_MESSAGES } from "@/lib/demo/demo-project";

export const instant = false;

export default function DemoConversationPage() {
  return (
    <Suspense fallback="Loading conversation…">
      <ConversationView projectId="demo" projectTitle="Food Ordering Platform – Demo" assignedDeveloperName={null} readOnly demoMessages={DEMO_MESSAGES} />
    </Suspense>
  );
}
