import { redirect } from "next/navigation";

export const instant = false;

/**
 * Customer login was removed. Customers use the workspace without an account.
 * A stale /login?next=/admin... link still reaches the admin portal.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const next = params.next;
  if (
    next &&
    next.startsWith("/admin") &&
    !next.startsWith("//") &&
    !next.includes("\\")
  ) {
    redirect(next);
  }
  redirect("/dashboard");
}
