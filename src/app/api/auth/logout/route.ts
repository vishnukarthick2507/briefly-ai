import { jsonOk, route } from "@/lib/server/api";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const POST = route(async () => {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Even if Supabase is unreachable, clear the local response below.
  }
  return jsonOk({ signedOut: true });
});
