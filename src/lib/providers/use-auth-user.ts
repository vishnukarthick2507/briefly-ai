"use client";

import { useSyncExternalStore } from "react";
import {
  getAuthSnapshot,
  getServerAuthSnapshot,
  subscribeAuth,
  type AuthUser,
} from "@/lib/services/auth-service";

/**
 * Reads the browser-only demo session without a hydration mismatch. Replace
 * the store with a Supabase session provider when authentication is connected.
 */
export function useAuthUser(): AuthUser {
  return useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    getServerAuthSnapshot,
  );
}
