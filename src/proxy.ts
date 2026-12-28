import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Customer workspace paths that get an invisible guest session on first visit. */
const CUSTOMER_PREFIXES = ["/dashboard", "/projects", "/api/projects", "/admin", "/api/admin"];

function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function needsGuestSession(pathname: string): boolean {
  return CUSTOMER_PREFIXES.some((prefix) => isUnder(pathname, prefix));
}

/**
 * Next.js 16 Proxy: refreshes Supabase cookies and starts invisible customer
 * guest sessions. The public admin surface is a read-only demo; all admin
 * data APIs and mutation handlers retain their server-side requireAdmin guard.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const { pathname } = request.nextUrl;

  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
          });
        });
      },
    },
  });

  let user: { id: string } | null = null;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
  } catch {
    user = null;
  }

  if (!user && needsGuestSession(pathname)) {
    try {
      await supabase.auth.signInAnonymously({
        options: { data: { full_name: "Guest user" } },
      });
    } catch {
      // Customer APIs return a clear configuration error if guest auth is unavailable.
    }
  }

  // /admin is intentionally public for the hackathon demo. This does not
  // grant access to protected admin APIs or database records.
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
