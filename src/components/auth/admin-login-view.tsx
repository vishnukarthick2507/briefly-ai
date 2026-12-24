"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Lock, Mail, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/form-controls";
import { useToast } from "@/components/ui/toast";
import { authService } from "@/lib/services/auth-service";
import { cn } from "@/lib/utils";

interface AdminLoginViewProps {
  nextPath?: string;
  authError?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function AdminLoginView({ nextPath, authError }: AdminLoginViewProps) {
  const router = useRouter();
  const { toast } = useToast();
  const destination = nextPath ?? "/admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [banner, setBanner] = useState<{ variant: "error" | "info"; message: string } | null>(
    authError ? { variant: "error", message: "Sign in could not be completed. Please try again." } : null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  function validate(): { email?: string; password?: string } {
    const next: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      next.email = "Enter your email address.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      next.email = "Enter a valid email address, such as name@company.com.";
    }
    if (!password) {
      next.password = "Enter your password.";
    } else if (password.length < 6) {
      next.password = "Password must be at least 6 characters.";
    }
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setBanner(null);
      return;
    }

    setSubmitting(true);
    setBanner(null);
    try {
      const user = await authService.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (user.role !== "admin") {
        setBanner({
          variant: "error",
          message: "This account is not authorized as an admin. Please use an authorized admin account.",
        });
        return;
      }

      toast({
        title: `Welcome back, ${user.name.split(" ")[0]}`,
        description: "You are signed in to the admin portal.",
        variant: "success",
      });
      window.location.assign(destination);
    } catch (error) {
      setBanner({
        variant: "error",
        message:
          error instanceof Error && error.message
            ? error.message
            : "We could not sign you in right now. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#060711] text-slate-100 flex items-center justify-center">
      <div className="w-full max-w-md px-5 py-8">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-400 transition hover:text-white"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Home
          </Link>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0a0c1c]/80 p-8 backdrop-blur">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-200">
              <ShieldCheck className="size-[18px]" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">
                Agency Admin
              </p>
              <h1 className="text-xl font-semibold tracking-[-0.02em] text-white">
                Agency Admin Login
              </h1>
            </div>
          </div>

          <p className="mb-6 text-sm leading-6 text-slate-400">
            Sign in with your authorized admin credentials to access the Briefly AI admin portal.
          </p>

          {banner ? (
            <div
              role={banner.variant === "error" ? "alert" : "status"}
              className={cn(
                "mb-5 rounded-xl border px-4 py-3 text-[13px] leading-5",
                banner.variant === "error"
                  ? "border-rose-400/25 bg-rose-500/10 text-rose-100"
                  : "border-amber-400/25 bg-amber-500/10 text-amber-100",
              )}
            >
              {banner.message}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="auth-email">Email address</Label>
              <Input
                id="auth-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="admin@company.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setErrors((current) => ({ ...current, email: undefined }));
                  if (banner) setBanner(null);
                }}
                leadingIcon={<Mail className="size-4" aria-hidden />}
                error={Boolean(errors.email)}
                aria-describedby={errors.email ? "auth-email-error" : undefined}
              />
              <span id="auth-email-error">
                <FieldError>{errors.email}</FieldError>
              </span>
            </div>

            <div className="space-y-2">
              <Label htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setErrors((current) => ({ ...current, password: undefined }));
                  if (banner) setBanner(null);
                }}
                leadingIcon={<Lock className="size-4" aria-hidden />}
                error={Boolean(errors.password)}
                aria-describedby={errors.password ? "auth-password-error" : undefined}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-200"
                  >
                    {showPassword ? (
                      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
                    ) : (
                      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                    )}
                  </button>
                }
              />
              <span id="auth-password-error">
                <FieldError>{errors.password}</FieldError>
              </span>
            </div>

            <Button
              type="submit"
              size="lg"
              className="mt-2 w-full"
              loading={submitting}
              rightIcon={submitting ? undefined : <ArrowRight className="size-4" aria-hidden />}
            >
              {submitting ? "Signing in…" : "Sign in to Admin"}
            </Button>
          </form>

          <p className="mt-6 text-center text-[11px] leading-5 text-slate-500">
            This portal is for authorized agency administrators only.
            <br />
            Contact your administrator if you need access.
          </p>
        </div>
      </div>
    </div>
  );
}