"use client";

import { useState, type ReactNode } from "react";
import type { Project, CreateProjectInput, RequirementEdit, ReviewDecision, SubmitProjectInput, AnswerInput } from "@/types";
import { ProjectContext } from "@/lib/providers/project-provider";
import { DEMO_PROJECT } from "@/lib/demo/demo-project";
import { useToast } from "@/components/ui/toast";

const DEMO_MESSAGE = "The sample project cannot be changed. Start your own project to try this. No account is needed.";

export function DemoProjectProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [projects] = useState<Project[]>([DEMO_PROJECT]);

  function block(): never {
    toast({ title: "Read-only sample", description: DEMO_MESSAGE, variant: "info" });
    throw new Error(DEMO_MESSAGE);
  }

  const value = {
    projects,
    sampleProject: DEMO_PROJECT,
    ready: true,
    loadError: null,
    reload: async () => {},
    createProject: async (_input: CreateProjectInput) => block(),
    updateProject: async (_projectId: string, _input: { title?: string; description?: string }) => block(),
    deleteProject: async (_projectId: string) => block(),
    analyzeProject: async (_projectId: string) => block(),
    submitProject: async (_projectId: string, _input: SubmitProjectInput) => block(),
    updateRequirement: async (_projectId: string, _requirementId: string, _edit: RequirementEdit) => block(),
    reviewRequirement: async (_projectId: string, _requirementId: string, _decision: ReviewDecision) => block(),
    answerQuestion: async (_projectId: string, _questionId: string, _input: AnswerInput) => block(),
    generateBrief: async (_projectId: string) => block(),
    clearWorkspace: async () => block(),
    restoreDemoProjects: async () => block(),
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}
