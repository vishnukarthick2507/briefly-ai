import { redirect } from "next/navigation";

/** Customer signup was removed. Customers start a project without an account. */
export default function SignupPage() {
  redirect("/projects/new");
}
