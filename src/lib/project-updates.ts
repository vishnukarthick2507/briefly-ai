import type { Project } from "@/types";

type Listener = (project: Project) => void;

const listeners = new Set<Listener>();

/** Tells every open view about a saved change, so no page keeps an old copy. */
export function publishProject(project: Project): void {
  listeners.forEach((listener) => listener(project));
}

/** Returns a function that stops listening. */
export function subscribeToProject(projectId: string, listener: Listener): () => void {
  const onChange: Listener = (project) => {
    if (project.id === projectId) listener(project);
  };
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}
