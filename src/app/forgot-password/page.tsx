import { redirect } from "next/navigation";

/** Customer password reset was removed. Customers use no password. */
export default function ForgotPasswordPage() {
  redirect("/dashboard");
}
