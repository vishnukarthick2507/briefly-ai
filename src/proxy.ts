import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isDemoDeveloperEmail } from "@/lib/developer-teams";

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
 * guest sessions. No page asks for a login: the admin area is open to visitors by
 * design, and the server hides contact details in every response it sends them.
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

  let user: { id: string; email?: string } | null = null;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
  } catch {
    user = null;
  }

  if ((!user || isDemoDeveloperEmail(user.email)) && needsGuestSession(pathname)) {
    try {
      await supabase.auth.signInAnonymously({
        options: { data: { full_name: "Guest user" } },
      });
    } catch {
      // Customer APIs return a clear configuration error if guest auth is unavailable.
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4)$).*)",
  ],
};
