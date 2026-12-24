import type { Metadata } from "next";
import { AuthView } from "@/components/auth/auth-view";

// Reads ?next= at request time, so this route cannot be prerendered.
export const instant = false;

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your Briefly AI workspace.",
};

function safeNext(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return undefined;
  }
  return value;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  return <AuthView mode="login" nextPath={safeNext(params.next)} authError={params.error} />;
}
