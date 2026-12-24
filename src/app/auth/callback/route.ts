import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { appOrigin, safeNextPath } from "@/lib/server/auth-helpers";

function loginError(request: Request, code: string) {
  return NextResponse.redirect(
    new URL(`/login?error=${encodeURIComponent(code)}`, appOrigin(request)),
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const providerError = url.searchParams.get("error") || url.searchParams.get("error_code");
  const next = safeNextPath(url.searchParams.get("next"));

  // Google or Supabase can redirect here with an error when the user cancels
  // or the provider fails. Never forward raw provider text to the browser.
  if (providerError) {
    const code = /access_denied|cancel|user_cancelled/i.test(providerError)
      ? "access_denied"
      : "oauth_failed";
    return loginError(request, code);
  }

  if (!code) {
    return loginError(request, "missing_code");
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error(
        JSON.stringify({
          scope: "auth",
          event: "oauth_callback_failed",
          message: error.message.slice(0, 200),
        }),
      );
      return loginError(request, "oauth_failed");
    }
  } catch {
    return loginError(request, "not_configured");
  }

  return NextResponse.redirect(new URL(next, appOrigin(request)));
}
