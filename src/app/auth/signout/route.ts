import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore; still redirect.
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export async function POST(request: Request) {
  return GET(request);
}
