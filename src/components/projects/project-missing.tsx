import Link from "next/link";
import { FolderX } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export function ProjectMissing({
  title = "Project not found",
  description = "This project does not exist in the local demo workspace. It may have been removed from this browser, or the link may be out of date.",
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
