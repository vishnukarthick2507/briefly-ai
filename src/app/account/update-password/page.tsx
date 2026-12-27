import { redirect } from "next/navigation";

/** Customer password update was removed. Customers use no password. */
export default function UpdatePasswordPage() {
  redirect("/dashboard");
}
