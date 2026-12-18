import type { Metadata } from "next";
import { AuthView } from "@/components/auth/auth-view";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your Briefly AI workspace.",
};

export default function LoginPage() {
  return <AuthView mode="login" />;
}
