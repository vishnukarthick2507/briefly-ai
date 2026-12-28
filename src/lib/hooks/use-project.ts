"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Project } from "@/types";
import { subscribeToProject } from "@/lib/project-updates";
import { ProjectContext } from "@/lib/providers/project-provider";
import { projectService } from "@/lib/services";

export interface UseProjectResult {
  project: Project | null;
  ready: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Loads a single project through the authenticated, authorized server-side
 * project lookup (`GET /api/projects/:id`).
 *
 * Unlike the shared workspace list, this always uses the actual project ID and
 * resolves guest ownership through the existing guest-session mechanism
 * (`requireCustomer` / `requireProjectAccess`) against the production database.
 * It never falls back to localStorage. Inside /demo it returns the built-in
 * sample project and makes no request.
 *
 * A genuine not-found/inaccessible project yields `project: null` with
 * `error: null`. Network or API failures yield `error` set and `project: null`,
 * so callers can distinguish them from a real missing project.
 */
export function useProject(projectId: string | undefined | null): UseProjectResult {
  const sample = useContext(ProjectContext)?.sampleProject ?? null;
  const [project, setProject] = useState<Project | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(true);

  const load = useCallback(async () => {
    if (sample) return;
    if (!projectId) {
      setProject(null);
      setError(null);
      setReady(true);
      return;
    }
    setError(null);
    try {
      const data = await projectService.getProject(projectId);
      if (!active.current) return;
      setProject(data ?? null);
    } catch (err) {
      if (!active.current) return;
      setProject(null);
      setError(err instanceof Error ? err.message : "Failed to load the project.");
    } finally {
      if (!active.current) return;
      setReady(true);
    }
  }, [projectId, sample]);

  useEffect(() => {
    active.current = true;
    const first = window.setTimeout(() => void load(), 0);
    return () => {
      active.current = false;
      window.clearTimeout(first);
    };
  }, [load]);

  useEffect(() => (projectId ? subscribeToProject(projectId, setProject) : undefined), [projectId]);

  if (sample) return { project: sample, ready: true, error: null, reload: load };
  return { project, ready, error, reload: load };
}
