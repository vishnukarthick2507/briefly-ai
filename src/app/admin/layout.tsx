import { redirect } from "next/navigation";

export const instant = false;
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <>{children}</>;
  }
  let allowed = false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();
      allowed = profile?.role === "developer" || profile?.role === "admin";
    }
  } catch {
    allowed = false;
  }
  if (!allowed) redirect("/dashboard");
  return <>{children}</>;
}
