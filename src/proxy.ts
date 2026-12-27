import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ADMIN_PREFIX = "/admin";
/** Customer workspace paths that get an invisible guest session on first visit. */
const CUSTOMER_PREFIXES = ["/dashboard", "/projects", "/api/projects"];

function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function needsGuestSession(pathname: string): boolean {
  return CUSTOMER_PREFIXES.some((prefix) => isUnder(pathname, prefix));
}

/**
 * Next.js 16 Proxy: refreshes the Supabase session cookies, sends guest
 * visitors into an invisible anonymous session for the customer workspace,
 * and redirects unauthenticated requests away from /admin.
 *
 * Admin authentication is unchanged. Real authorization is always enforced
 * again in Route Handlers, layouts and Row Level Security.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const { pathname } = request.nextUrl;
  request.headers.set("x-pathname", pathname);

  if (!url || !key) {
    return NextResponse.next();
  }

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

  let user: { id: string; is_anonymous?: boolean } | null = null;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
  } catch {
    user = null;
  }

  // Customers need no account. Create an invisible guest session the first
  // time they enter the real workspace. /demo and / never create a session.
  if (!user && needsGuestSession(pathname)) {
    try {
      const { data, error } = await supabase.auth.signInAnonymously({
        options: { data: { full_name: "Guest user" } },
      });
      if (!error && data.user) {
        user = data.user;
      }
    } catch {
      // If anonymous sign-in is unavailable, route handlers return a clear 503.
    }
  }

  const adminArea = isUnder(pathname, ADMIN_PREFIX);
  const adminLogin = pathname === "/admin/login";
  if (adminArea && !adminLogin && (!user || user.is_anonymous === true)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/admin/login";
    redirectUrl.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
