import type { Metadata } from "next";
import { NewProjectView } from "@/components/projects/new-project-view";

export const metadata: Metadata = {
  title: "New project",
  description: "Capture a client idea and turn it into traceable requirements.",
};

export default function NewProjectPage() {
  return <NewProjectView />;
}
