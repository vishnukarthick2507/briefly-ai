"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Logo } from "@/components/navigation/logo";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { AuthError, authService } from "@/lib/services/auth-service";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const result = await authService.requestPasswordReset(email);
      setMessage(result);
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Could not request a password reset.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10 text-slate-100">
      <Logo />
      <h1 className="mt-8 text-2xl font-semibold text-white">Reset your password</h1>
      <p className="mt-2 text-sm text-slate-400">
        Enter your account email. We will request a secure reset link from Supabase Auth.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="reset-email">Email address</Label>
          <Input
            id="reset-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        {message ? (
          <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-sm text-emerald-100">
            {message}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Send reset link
        </Button>
      </form>
      <Link href="/login" className="mt-6 text-center text-sm text-violet-300 hover:underline">
        Back to sign in
      </Link>
    </div>
  );
}
