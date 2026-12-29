import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Session-scoped Supabase clients. These use the publishable/anon key and the
 * signed-in user's cookies so every query runs under Row Level Security.
 * No service-role key is used anywhere in this application.
 */
export type SessionKind = "visitor" | "team";

/**
 * Developer teams keep their session in a separate cookie. Without it, opening
 * a team would replace the visitor's guest session and hide their own projects.
 */
export const TEAM_SESSION_COOKIE = "briefly-team-session";

export async function createSupabaseServerClient(
  session: SessionKind = "visitor",
): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase is not configured.");
  }

  return createServerClient(url, key, {
    ...(session === "team" ? { cookieOptions: { name: TEAM_SESSION_COOKIE } } : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              path: "/",
            });
          });
        } catch {
          // Called from a Server Component render; the proxy refreshes cookies.
        }
      },
    },
  });
}