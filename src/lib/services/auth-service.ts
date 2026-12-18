import { titleFromEmail } from "@/lib/utils";
import { isDemoMode } from "@/lib/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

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

export interface AuthService {
  signInWithPassword(input: { email: string; password: string }): Promise<AuthUser>;
  signUpWithPassword(input: SignUpInput): Promise<AuthUser>;
  signInWithGoogle(): Promise<AuthUser>;
  signOut(): Promise<void>;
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

let cachedUser: AuthUser =
  typeof window !== "undefined" ? readStoredUser() ?? DEFAULT_DEMO_USER : DEFAULT_DEMO_USER;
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
    throw new AuthError("Google sign-in is not connected in this demo. Use email and password to continue.", "not_configured");
  },
  async signOut() {
    await wait(220);
    clearStoredUser();
    publishUser(DEFAULT_DEMO_USER);
  },
};

// ---------- Supabase implementation ----------
function toAuthUser(user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> }): AuthUser {
  const meta = user.user_metadata ?? {};
  const name =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    titleFromEmail(user.email ?? "");
  return { id: user.id, name, email: user.email ?? "" };
}

async function initSupabaseAuthStore() {
  if (typeof window === "undefined") return;
  try {
    const supabase = createSupabaseBrowserClient();
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      publishUser(toAuthUser(data.session.user));
    }
    supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        publishUser(toAuthUser(session.user));
      } else {
        publishUser(DEFAULT_DEMO_USER);
      }
    });
  } catch {
    // ignore
  }
}

if (!isDemoMode && typeof window !== "undefined") {
  void initSupabaseAuthStore();
}

const supabaseAuthService: AuthService = {
  async signInWithPassword(input) {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: input.email.trim(),
      password: input.password,
    });
    if (error || !data.user) {
      throw new AuthError(error?.message ?? "Invalid credentials.", "invalid_credentials");
    }
    const user = toAuthUser(data.user);
    publishUser(user);
    return user;
  },
  async signUpWithPassword(input) {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: { data: { full_name: input.name.trim() } },
    });
    if (error || !data.user) {
      throw new AuthError(error?.message ?? "Sign up failed.", "unknown");
    }
    const user = toAuthUser(data.user);
    publishUser(user);
    return user;
  },
  async signInWithGoogle() {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      throw new AuthError(error.message, "not_configured");
    }
    // Redirect happens; return current snapshot.
    return getAuthSnapshot();
  },
  async signOut() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    publishUser(DEFAULT_DEMO_USER);
  },
};

export const authService: AuthService = isDemoMode ? demoAuthService : supabaseAuthService;
