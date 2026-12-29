import Link from "next/link";
import { FolderX } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export function ProjectMissing({
  title = "Project not found",
  description = "This project was not found in your workspace. It may have been deleted, or it belongs to a different browser session.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <EmptyState
      icon={FolderX}
      title={title}
      description={description}
      action={
        <Link href="/dashboard" className={buttonStyles("primary", "md")}>
          Back to dashboard
        </Link>
      }
    />
  );
}
