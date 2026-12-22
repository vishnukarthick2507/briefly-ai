"use client";

import { useSyncExternalStore } from "react";
import {
  getAuthSnapshot,
  getServerAuthSnapshot,
  subscribeAuth,
  type AuthUser,
} from "@/lib/services/auth-service";

/**
 * Reads the current session user. In real deployments this is null until the
 * Supabase session is known, or while signed out. Demo mode returns its
 * labelled local user.
 */
export function useAuthUser(): AuthUser | null {
  return useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    getServerAuthSnapshot,
  );
}
