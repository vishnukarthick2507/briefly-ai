import { redirect } from "next/navigation";

/** Customer email verification was removed. Customers use no email. */
export default function VerifyEmailPage() {
  redirect("/dashboard");
}
