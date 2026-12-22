"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  FileCheck2,
  Lock,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Logo } from "@/components/navigation/logo";
import { Button, buttonStyles } from "@/components/ui/button";
import {
  FieldError,
  FieldHint,
  Input,
  Label,
} from "@/components/ui/form-controls";
import { useToast } from "@/components/ui/toast";
import { isDemoMode } from "@/lib/config";
import { AuthError, authService } from "@/lib/services/auth-service";
import { cn } from "@/lib/utils";

type AuthMode = "login" | "signup";
type FieldName = "name" | "email" | "password" | "confirmPassword" | "terms";

interface AuthFormState {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  terms: boolean;
}

type FormErrors = Partial<Record<FieldName, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Google sign-in was cancelled. You can try again or use email and password.",
  missing_code: "Google sign-in could not be completed. Please try again or use email and password.",
  oauth_failed: "Google sign-in could not be completed. Please try again or use email and password.",
  not_configured: "Google sign-in is not configured. Use email and password to continue.",
};

function authErrorMessage(code: string | undefined): string {
  if (!code) return "Sign in could not be completed. Please try again.";
  return AUTH_ERROR_MESSAGES[code] ?? "Sign in could not be completed. Please try again.";
}

const BRAND_POINTS = [
  {
    icon: ShieldCheck,
    title: "Evidence stays attached",
    description: "Every requirement keeps the source sentence or client answer behind it.",
  },
  {
    icon: BadgeCheck,
    title: "Approval stays explicit",
    description: "AI suggestions are never presented as client-confirmed scope.",
  },
  {
    icon: FileCheck2,
    title: "Briefs arrive audited",
    description: "Open questions and unapproved assumptions are flagged before export.",
  },
];

const FLOW_STEPS = ["Raw idea", "Traceable requirements", "Audited brief"];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 0 0-9.82 6.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}

function GoogleMark() {
  return <GoogleIcon />;
}

export function AuthView({
  mode,
  nextPath,
  authError,
}: {
  mode: AuthMode;
  nextPath?: string;
  authError?: string;
}) {
  const isSignup = mode === "signup";
  const router = useRouter();
  const { toast } = useToast();
  const demo = isDemoMode;
  const destination = nextPath ?? "/dashboard";

  const [form, setForm] = useState<AuthFormState>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    terms: false,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [banner, setBanner] = useState<{
    variant: "error" | "info";
    message: string;
  } | null>(
    authError
      ? {
          variant: "error",
          message: authErrorMessage(authError),
        }
      : null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  function updateField<K extends FieldName>(field: K, value: AuthFormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (banner) setBanner(null);
  }

  function validate(): FormErrors {
    const next: FormErrors = {};
    if (isSignup) {
      if (form.name.trim().length < 2) {
        next.name = "Enter your full name (at least 2 characters).";
      }
    }

    const email = form.email.trim();
    if (!email) {
      next.email = "Enter your email address.";
    } else if (!EMAIL_PATTERN.test(email)) {
      next.email = "Enter a valid email address, such as name@company.com.";
    }

    if (!form.password) {
      next.password = "Enter your password.";
    } else if (isSignup) {
      if (form.password.length < 8) {
        next.password = "Use at least 8 characters.";
      } else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
        next.password = "Include at least one letter and one number.";
      }
    } else if (form.password.length < 6) {
      next.password = "Password must be at least 6 characters.";
    }

    if (isSignup) {
      if (!form.confirmPassword) {
        next.confirmPassword = "Re-enter your password.";
      } else if (form.confirmPassword !== form.password) {
        next.confirmPassword = "Passwords do not match.";
      }
      if (!form.terms) {
        next.terms = demo
          ? "Confirm that you understand this is a local demo."
          : "Confirm that you agree to create an account.";
      }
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
      if (isSignup) {
        const result = await authService.signUpWithPassword({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
        });
        if (result.needsEmailConfirmation) {
          setBanner({
            variant: "info",
            message:
              "Check your email for a confirmation link, then sign in to your workspace.",
          });
          return;
        }
        toast({
          title: `Welcome to Briefly AI, ${result.user.name.split(" ")[0]}`,
          description: demo
            ? "Your demo workspace is ready. No real account was created."
            : "Your account is ready.",
          variant: "success",
        });
      } else {
        const user = await authService.signInWithPassword({
          email: form.email.trim(),
          password: form.password,
        });
        toast({
          title: `Welcome back, ${user.name.split(" ")[0]}`,
          description: demo
            ? "You are signed in to the local demo workspace."
            : "You are signed in.",
          variant: "success",
        });
      }
      // Use a full navigation so the proxy and route handlers see the fresh
      // Supabase cookies and no stale client-router cache for /dashboard.
      if (demo) {
        router.push(destination);
      } else {
        window.location.assign(destination);
      }
    } catch (error) {
      setBanner({
        variant: "error",
        message:
          error instanceof AuthError
            ? error.message
            : "We could not sign you in right now. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    setBanner(null);
    try {
      await authService.signInWithGoogle(nextPath);
      if (demo) {
        router.push(destination);
      }
    } catch (error) {
      setBanner({
        variant: demo ? "info" : "error",
        message:
          error instanceof AuthError
            ? error.message
            : demo
              ? "Google sign-in is not connected in this demo."
              : "Google sign-in could not be started. Please try again or use email and password.",
      });
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#060711] text-slate-100 lg:grid lg:grid-cols-[1.02fr_0.98fr]">
      {/* Brand panel */}
      <aside className="relative hidden min-h-screen flex-col justify-between overflow-hidden border-r border-white/[0.06] bg-[#080a17] p-12 lg:sticky lg:top-0 lg:flex lg:h-screen xl:p-16">
        <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden
          className="pointer-events-none absolute -left-40 top-[-10rem] size-[34rem] rounded-full bg-violet-600/25 blur-[120px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-56 -right-32 size-[30rem] rounded-full bg-indigo-600/20 blur-[120px]"
        />

        <div className="relative">
          <Logo />
        </div>

        <div className="relative max-w-lg py-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-200">
            Requirement engineering, reimagined
          </div>
          <h2 className="mt-6 text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.04em] text-white xl:text-[2.9rem]">
            Clarity starts before the first line of code.
          </h2>
          <p className="mt-5 max-w-md text-[15px] leading-7 text-slate-400">
            Briefly AI turns a raw client idea into requirements you can trace, question,
            and approve — before delivery starts.
          </p>

          <div className="mt-10 space-y-6">
            {BRAND_POINTS.map((point) => {
              const Icon = point.icon;
              return (
                <div key={point.title} className="flex gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-200">
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{point.title}</h3>
                    <p className="mt-1 max-w-sm text-[13px] leading-6 text-slate-400">
                      {point.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative rounded-2xl border border-white/[0.08] bg-[#0a0c1c]/80 p-4 backdrop-blur">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-300">
            {FLOW_STEPS.map((step, index) => (
              <span key={step} className="flex items-center gap-2">
                <span className="rounded-full border border-white/[0.08] bg-white/[0.035] px-2.5 py-1.5">
                  {step}
                </span>
                {index < FLOW_STEPS.length - 1 ? (
                  <ArrowRight className="size-3 text-slate-600" aria-hidden />
                ) : null}
              </span>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">
            Every step is inspectable. Nothing becomes confirmed scope without a human decision.
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <div className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between p-5 sm:p-8 lg:hidden">
          <Logo />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-400 transition hover:text-white"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Home
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8 lg:py-12">
          <div className="w-full max-w-[430px]">
            <div className="hidden justify-end lg:flex">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] font-medium text-slate-500 transition hover:text-white"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                Back to home
              </Link>
            </div>

            <div className="mt-6 lg:mt-10">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">
                {isSignup ? "Create your workspace" : "Welcome back"}
              </p>
              <h1 className="mt-3 text-pretty text-3xl font-semibold tracking-[-0.035em] text-white sm:text-[2.1rem]">
                {isSignup ? "Start building with Briefly AI." : "Sign in to Briefly AI."}
              </h1>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                {isSignup
                  ? "Create a workspace, capture your first idea, and turn it into a traceable brief."
                  : "Pick up where you left off: open projects, answer questions, and review briefs."}
              </p>
            </div>

            <div className="mt-8">
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                loading={googleLoading}
                leftIcon={googleLoading ? undefined : <GoogleMark />}
                onClick={() => {
                  void handleGoogle();
                }}
              >
                Continue with Google
              </Button>
              <p className="mt-2 text-center text-[11px] text-slate-500">
                {demo
                  ? "Google sign-in UI is ready for Supabase Auth. It is not connected in this demo."
                  : "You will be redirected to Google to finish signing in."}
              </p>
            </div>

            <div className="my-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/[0.07]" />
              <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-600">
                or continue with email
              </span>
              <span className="h-px flex-1 bg-white/[0.07]" />
            </div>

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
              {isSignup ? (
                <div className="space-y-2">
                  <Label htmlFor="auth-name">Full name</Label>
                  <Input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Priya Sharma"
                    value={form.name}
                    onChange={(event) => updateField("name", event.target.value)}
                    leadingIcon={<UserRound className="size-4" aria-hidden />}
                    error={Boolean(errors.name)}
                    aria-describedby={errors.name ? "auth-name-error" : undefined}
                  />
                  <span id="auth-name-error">
                    <FieldError>{errors.name}</FieldError>
                  </span>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="auth-email">Email address</Label>
                <Input
                  id="auth-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  leadingIcon={<Mail className="size-4" aria-hidden />}
                  error={Boolean(errors.email)}
                  aria-describedby={errors.email ? "auth-email-error" : undefined}
                />
                <span id="auth-email-error">
                  <FieldError>{errors.email}</FieldError>
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="auth-password">Password</Label>
                  {!isSignup ? (
                    <Link
                      href="/forgot-password"
                      className="text-[11px] font-medium text-violet-300 hover:text-violet-200"
                    >
                      Forgot password?
                    </Link>
                  ) : null}
                </div>
                <Input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  placeholder={isSignup ? "At least 8 characters, with a number" : "Enter your password"}
                  value={form.password}
                  onChange={(event) => updateField("password", event.target.value)}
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
                        <EyeOff className="size-4" aria-hidden />
                      ) : (
                        <Eye className="size-4" aria-hidden />
                      )}
                    </button>
                  }
                />
                <span id="auth-password-error">
                  <FieldError>{errors.password}</FieldError>
                </span>
                {isSignup && !errors.password ? (
                  <FieldHint>Use 8 or more characters, including at least one letter and one number.</FieldHint>
                ) : null}
              </div>

              {isSignup ? (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="auth-confirm">Confirm password</Label>
                    <Input
                      id="auth-confirm"
                      name="confirmPassword"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Re-enter your password"
                      value={form.confirmPassword}
                      onChange={(event) => updateField("confirmPassword", event.target.value)}
                      leadingIcon={<Lock className="size-4" aria-hidden />}
                      error={Boolean(errors.confirmPassword)}
                      aria-describedby={errors.confirmPassword ? "auth-confirm-error" : undefined}
                      trailing={
                        <button
                          type="button"
                          onClick={() => setShowConfirm((value) => !value)}
                          aria-label={showConfirm ? "Hide password confirmation" : "Show password confirmation"}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-200"
                        >
                          {showConfirm ? (
                            <EyeOff className="size-4" aria-hidden />
                          ) : (
                            <Eye className="size-4" aria-hidden />
                          )}
                        </button>
                      }
                    />
                    <span id="auth-confirm-error">
                      <FieldError>{errors.confirmPassword}</FieldError>
                    </span>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="auth-terms"
                      className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5 text-[13px] leading-5 text-slate-300"
                    >
                      <input
                        id="auth-terms"
                        name="terms"
                        type="checkbox"
                        checked={form.terms}
                        onChange={(event) => updateField("terms", event.target.checked)}
                        aria-invalid={Boolean(errors.terms) || undefined}
                        aria-describedby={errors.terms ? "auth-terms-error" : undefined}
                        className="mt-0.5 size-4 shrink-0 rounded border-white/20 bg-white/[0.04] accent-violet-500"
                      />
                      <span>
                        {demo
                          ? "I understand this is a frontend demo. No real account is created and nothing is sent to a server."
                          : "I agree to create an account and use Briefly AI responsibly."}
                      </span>
                    </label>
                    <span id="auth-terms-error">
                      <FieldError>{errors.terms}</FieldError>
                    </span>
                  </div>
                </>
              ) : null}

              <Button
                type="submit"
                size="lg"
                className="mt-2 w-full"
                loading={submitting}
                rightIcon={submitting ? undefined : <ArrowRight className="size-4" aria-hidden />}
              >
                {submitting
                  ? isSignup
                    ? "Creating workspace…"
                    : "Signing in…"
                  : isSignup
                    ? "Create account"
                    : "Sign in"}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-400">
              {isSignup ? "Already have an account?" : "New to Briefly AI?"}{" "}
              <Link
                href={isSignup ? "/login" : "/signup"}
                className="font-semibold text-violet-300 transition hover:text-violet-200"
              >
                {isSignup ? "Sign in" : "Create an account"}
              </Link>
            </p>

            {demo ? (
              <div className="mt-8 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-center text-[11px] leading-5 text-slate-500">
                <span className="font-medium text-slate-400">Demo mode</span> · No real account
                is created. Your session stays in this browser.
              </div>
            ) : null}
          </div>
        </div>

        <div className="px-5 pb-6 text-center text-[11px] text-slate-600 sm:px-8">
          <Link href="/" className={buttonStyles("ghost", "sm", "hidden lg:inline-flex")}>
            <ArrowLeft className="size-3.5" aria-hidden />
            Explore Briefly AI
          </Link>
        </div>
      </div>
    </div>
  );
}
