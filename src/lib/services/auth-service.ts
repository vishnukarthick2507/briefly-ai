import { titleFromEmail } from "@/lib/utils";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

export type AuthErrorCode = "not_configured" | "invalid_credentials" | "unknown";

export class AuthError extends Error {
  code: AuthErrorCode;

  constructor(message: string, code: AuthErrorCode = "unknown") {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

/**
 * Integration boundary for authentication. The demo implementation keeps a
 * browser-only session. A Supabase adapter can replace it with
 * `signInWithPassword`, `signUp`, and `signInWithOAuth` from `@supabase/ssr`
 * and redirect OAuth callbacks to `/auth/callback`, without changing forms.
 */
export interface AuthService {
  signInWithPassword(input: { email: string; password: string }): Promise<AuthUser>;
  signUpWithPassword(input: SignUpInput): Promise<AuthUser>;
  signInWithGoogle(): Promise<AuthUser>;
  signOut(): Promise<void>;
}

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
    // The in-memory snapshot still works for this tab if storage is blocked.
  }
}

function clearStoredUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in demo mode.
  }
}

let cachedUser: AuthUser = typeof window !== "undefined" ? (readStoredUser() ?? DEFAULT_DEMO_USER) : DEFAULT_DEMO_USER;
const listeners = new Set<() => void>();

function publishUser(user: AuthUser): void {
  cachedUser = user;
  listeners.forEach((listener) => listener());
}

export function subscribeAuth(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAuthSnapshot(): AuthUser {
  return cachedUser;
}

export function getServerAuthSnapshot(): AuthUser {
  return DEFAULT_DEMO_USER;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export const authService: AuthService = {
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
        : {
            id: `demo-${email}`,
            name: titleFromEmail(email),
            email,
          };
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
    };
    writeStoredUser(user);
    publishUser(user);
    return user;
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
};
