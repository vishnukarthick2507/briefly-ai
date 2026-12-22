import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { appOrigin } from "@/lib/server/auth-helpers";

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore; still redirect.
  }
  return NextResponse.redirect(new URL("/login", appOrigin(request)));
}

export async function POST(request: Request) {
  return GET(request);
}
