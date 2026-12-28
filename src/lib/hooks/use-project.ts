"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/types";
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
 * It never falls back to the local demo workspace or localStorage.
 *
 * A genuine not-found/inaccessible project yields `project: null` with
 * `error: null`. Network or API failures yield `error` set and `project: null`,
 * so callers can distinguish them from a real missing project.
 */
export function useProject(projectId: string | undefined | null): UseProjectResult {
  const [project, setProject] = useState<Project | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(true);

  const load = useCallback(async () => {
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
  }, [projectId]);

  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
    };
  }, [load]);

  return { project, ready, error, reload: load };
}
