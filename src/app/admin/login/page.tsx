import type { Metadata } from "next";
import { AdminLoginView } from "@/components/auth/admin-login-view";
import { DemoCredentialsCard } from "@/components/auth/demo-credentials-card";

export const instant = false;

export const metadata: Metadata = {
  title: "Agency Admin Login",
  description: "Sign in to the Briefly AI admin portal.",
};

function safeNext(value: string | undefined): string | undefined {
  if (!value) return "/admin";
  if (!value.startsWith("/admin") || value.startsWith("//") || value.includes("\\")) {
    return "/admin";
  }
  return value;
}

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <>
      <DemoCredentialsCard />
      <AdminLoginView nextPath={safeNext(params.next)} authError={params.error} />
    </>
  );
}