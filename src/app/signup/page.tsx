import type { Metadata } from "next";
import { AuthView } from "@/components/auth/auth-view";

// Reads ?next= at request time, so this route cannot be prerendered.
export const instant = false;

export const metadata: Metadata = {
  title: "Create account",
  description: "Create your Briefly AI workspace.",
};

function safeNext(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return undefined;
  }
  return value;
}

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return <AuthView mode="signup" nextPath={safeNext(params.next)} />;
}
