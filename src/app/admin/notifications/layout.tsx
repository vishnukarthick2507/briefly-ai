import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

/**
 * The notification dashboard is admin-only. Developers may still use the
 * review queue under /admin, but they must not open delivery records.
 */
export default async function AdminNotificationsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <>{children}</>;
  }

  // Session checks must run per request, never during static prerendering.
  await connection();

  let userId: string | null = null;
  let role: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      userId = data.user.id;
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();
      role = (profile?.role as string | undefined) ?? null;
    }
  } catch {
    userId = null;
    role = null;
  }

  if (!userId) redirect("/login?next=/admin/notifications");
  if (role !== "admin") redirect("/admin");
  return <>{children}</>;
}
