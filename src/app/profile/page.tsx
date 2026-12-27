import { redirect } from "next/navigation";

/** Customer profiles were removed. Public customers have no account. */
export default function ProfilePage() {
  redirect("/dashboard");
}
