import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/dashboard", "/projects", "/admin"];
const AUTH_PAGES = ["/login", "/signup"];

/** Helper: is this pathname under a protected prefix? */
function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Next.js 16 Proxy: refreshes the Supabase session cookies and performs an
 * optimistic redirect for unauthenticated page requests. Real authorization is
 * always enforced again in Route Handlers and Row Level Security.
 * When Supabase is not configured the app runs in labelled local demo mode.
 */

/** Exclude /admin/login from the "authenticated users redirect" check.
 * This lets the admin login page load even when the user already has a
 * session, so they can switch from client to admin (or vice versa) in the
 * same browser. The admin layout already skips its role guard for
 * /admin/login via the x-pathname header.
 */
const ADMIN_LOGIN_EXCEPTION = "/admin/login";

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

  let user: { id: string } | null = null;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
  } catch {
    user = null;
  }

  if (!user && isProtected(pathname) && pathname !== "/admin/login") {
    const redirectUrl = request.nextUrl.clone();
    const adminArea = pathname === "/admin" || pathname.startsWith("/admin/");
    redirectUrl.pathname = adminArea ? "/admin/login" : "/login";
    redirectUrl.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(redirectUrl);
  }

  // ✅ FIX: Allow /admin/login to load even when user is authenticated,
  // so client↔admin session switching works. Other auth pages still redirect.
  if (
    user &&
    AUTH_PAGES.includes(pathname) &&
    pathname !== ADMIN_LOGIN_EXCEPTION
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = pathname.startsWith("/admin") ? "/admin" : "/dashboard";
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};