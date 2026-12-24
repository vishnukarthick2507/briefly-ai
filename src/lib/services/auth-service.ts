import { titleFromEmail } from "@/lib/utils";
import { isDemoMode } from "@/lib/config";
import type { UserRole } from "@/types";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  role?: UserRole;
}

export interface SignUpInput {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  password: string;
}

export type AuthErrorCode =
  | "not_configured"
  | "invalid_credentials"
  | "rate_limited"
  | "invalid_input"
  | "unknown";

export class AuthError extends Error {
  code: AuthErrorCode;

  constructor(message: string, code: AuthErrorCode = "unknown") {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

export interface SignUpResult {
  user: AuthUser;
  needsEmailConfirmation: boolean;
}

export interface AuthService {
  signInWithPassword(input: { email: string; password: string }): Promise<AuthUser>;
  signUpWithPassword(input: SignUpInput): Promise<SignUpResult>;
  signInWithGoogle(nextPath?: string): Promise<AuthUser | null>;
  signOut(): Promise<void>;
  resendVerification(email: string): Promise<string>;
  requestPasswordReset(email: string): Promise<string>;
  updatePassword(password: string): Promise<void>;
}

// ---------- Demo implementation (unchanged behavior) ----------
const SESSION_STORAGE_KEY = "briefly-ai:demo-user:v1";

export const DEFAULT_DEMO_USER: AuthUser = {
  id: "demo-user",
  name: "Aarav Mehta",
  email: "aarav@briefly.demo",
};

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AuthUser>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.email === "string"
  );
}

function readStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isAuthUser(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredUser(user: AuthUser): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

function clearStoredUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

let cachedUser: AuthUser | null = isDemoMode
  ? typeof window !== "undefined"
    ? readStoredUser() ?? DEFAULT_DEMO_USER
    : DEFAULT_DEMO_USER
  : null;
const listeners = new Set<() => void>();

function publishUser(user: AuthUser | null): void {
  cachedUser = user;
  listeners.forEach((listener) => listener());
}

export function subscribeAuth(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAuthSnapshot(): AuthUser | null {
  return cachedUser;
}

export function getServerAuthSnapshot(): AuthUser | null {
  return isDemoMode ? DEFAULT_DEMO_USER : null;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const demoAuthService: AuthService = {
  async signInWithPassword(input) {
    await wait(800);
    const email = input.email.trim().toLowerCase();
    if (input.password.length < 6) {
      throw new AuthError("Use a password with at least 6 characters.", "invalid_credentials");
    }
    const existing = readStoredUser();
    const user: AuthUser =
      existing && existing.email === email
        ? existing
        : { id: `demo-${email}`, name: titleFromEmail(email), email, role: "client" };
    writeStoredUser(user);
    publishUser(user);
    return user;
  },
  async signUpWithPassword(input) {
    await wait(900);
    const user: AuthUser = {
      id: `demo-${input.email.trim().toLowerCase()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone?.trim() || "",
      company: input.company?.trim() || "",
      role: "client",
    };
    writeStoredUser(user);
    publishUser(user);
    return { user, needsEmailConfirmation: false };
  },
  async signInWithGoogle() {
    await wait(450);
    throw new AuthError(
      "Google sign-in is not connected in this demo. Use email and password to continue.",
      "not_configured",
    );
  },
  async signOut() {
    await wait(220);
    clearStoredUser();
    publishUser(DEFAULT_DEMO_USER);
  },
  async resendVerification() {
    await wait(300);
    return "Demo mode does not send email.";
  },
  async requestPasswordReset() {
    await wait(300);
    throw new AuthError("Password reset is not available in demo mode.", "not_configured");
  },
  async updatePassword() {
    await wait(300);
    throw new AuthError("Password update is not available in demo mode.", "not_configured");
  },
};

// ---------- Server-session implementation ----------
// The browser never holds a Supabase session directly. Calls go to same-origin
// route handlers; the server sets HTTP-only cookies via @supabase/ssr.
interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: { code?: string; message?: string };
}

async function authFetch<T>(
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: init?.method ?? "GET",
      headers: {
        ...(init?.json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
      body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new AuthError("The server could not be reached. Please try again.", "unknown");
  }
  const envelope = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!response.ok || !envelope?.success) {
    const code = envelope?.error?.code;
    const message =
      envelope?.error?.message ??
      (response.status === 429
        ? "Too many attempts. Wait a moment and try again."
        : "Request failed. Please try again.");
    if (response.status === 429 || code === "RATE_LIMITED") {
      throw new AuthError(message, "rate_limited");
    }
    if (response.status === 401) throw new AuthError(message, "invalid_credentials");
    if (response.status === 400 || response.status === 403) {
      throw new AuthError(message, "invalid_input");
    }
    if (response.status === 503) throw new AuthError(message, "not_configured");
    throw new AuthError(message, "unknown");
  }
  return envelope.data;
}

let sessionRequested = false;

async function initServerSessionStore(): Promise<void> {
  if (typeof window === "undefined" || sessionRequested) return;
  sessionRequested = true;
  try {
    const data = await authFetch<{ user: AuthUser | null }>("/api/auth/session");
    publishUser(data.user);
  } catch {
    publishUser(null);
  }
}

if (!isDemoMode && typeof window !== "undefined") {
  void initServerSessionStore();
}

const serverAuthService: AuthService = {
  async signInWithPassword(input) {
    const data = await authFetch<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      json: { email: input.email.trim(), password: input.password },
    });
    publishUser(data.user);
    return data.user;
  },
  async signUpWithPassword(input) {
    const data = await authFetch<{ user: AuthUser; needsEmailConfirmation: boolean }>(
      "/api/auth/signup",
      {
        method: "POST",
        json: {
          name: input.name.trim(),
          email: input.email.trim(),
          phone: input.phone?.trim() || "",
          company: input.company?.trim() || "",
          password: input.password,
        },
      },
    );
    if (!data.needsEmailConfirmation) publishUser(data.user);
    return data;
  },
  async signInWithGoogle(nextPath?: string) {
    const query = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";
    const data = await authFetch<{ url: string }>(`/api/auth/google${query}`);
    window.location.assign(data.url);
    return null;
  },
  async signOut() {
    try {
      await authFetch<{ signedOut: boolean }>("/api/auth/logout", { method: "POST", json: {} });
    } finally {
      publishUser(null);
    }
  },
  async resendVerification(email: string) {
    const data = await authFetch<{ message: string }>("/api/auth/resend-verification", {
      method: "POST",
      json: { email: email.trim() },
    });
    return data.message;
  },
  async requestPasswordReset(email: string) {
    const data = await authFetch<{ message: string }>("/api/auth/password-reset", {
      method: "POST",
      json: { email: email.trim() },
    });
    return data.message;
  },
  async updatePassword(password: string) {
    await authFetch<{ updated: boolean }>("/api/auth/update-password", {
      method: "POST",
      json: { password },
    });
  },
};

export const authService: AuthService = isDemoMode ? demoAuthService : serverAuthService;
