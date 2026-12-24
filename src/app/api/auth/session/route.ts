import { jsonOk, route } from "@/lib/server/api";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const GET = route(async () => {
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    return jsonOk({ user: null });
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return jsonOk({ user: null });
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, email")
    .eq("id", data.user.id)
    .maybeSingle();
  const name =
    (typeof data.user.user_metadata?.full_name === "string" && data.user.user_metadata.full_name) ||
    (typeof data.user.user_metadata?.name === "string" && data.user.user_metadata.name) ||
    (profile?.full_name as string | undefined) ||
    (data.user.email ?? "User").split("@")[0];
  return jsonOk({
    user: {
      id: data.user.id,
      name,
      email: data.user.email ?? "",
      role: (profile?.role as string | undefined) ?? "client",
    },
  });
});
