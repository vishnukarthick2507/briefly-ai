import { Suspense } from "react";
import { ConversationView } from "@/components/projects/conversation-view";

export const instant = false;

export default async function ProjectConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback="Loading conversation…">
      <ConversationView projectId={id} />
    </Suspense>
  );
}
