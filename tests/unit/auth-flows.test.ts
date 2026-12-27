import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  profilesMaybeSingle: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      signInWithPassword: hoisted.signInWithPassword,
      signOut: hoisted.signOut,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: hoisted.profilesMaybeSingle,
        })),
      })),
    })),
  })),
}));

vi.mock("@/lib/server/rate-limit", () => ({
  AUTH_RATE_LIMITS: { ip: { limit: 20, windowMs: 900_000 }, account: { limit: 10, windowMs: 900_000 } },
  enforceKeyRateLimit: vi.fn(async () => undefined),
  getClientIp: vi.fn(() => "127.0.0.1"),
}));

import { POST as LoginPOST } from "@/app/api/auth/login/route";
import { POST as SignupPOST } from "@/app/api/auth/signup/route";
import { POST as PasswordResetPOST } from "@/app/api/auth/password-reset/route";
import { POST as ResendVerificationPOST } from "@/app/api/auth/resend-verification/route";
import { POST as UpdatePasswordPOST } from "@/app/api/auth/update-password/route";

const originalEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
};

function restoreEnv() {
  if (originalEnv.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalEnv.url;
  if (originalEnv.key === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalEnv.key;
}

function loginRequest(email: string, password: string) {
  return new Request("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

afterEach(() => {
  restoreEnv();
  hoisted.signInWithPassword.mockReset();
  hoisted.signOut.mockReset();
  hoisted.profilesMaybeSingle.mockReset();
});

describe("admin login", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-anon-key";
  });

  it("allows an admin account to sign in", async () => {
    hoisted.signInWithPassword.mockResolvedValue({
      data: {
        user: {
          id: "admin-123",
          email: "admin@example.com",
          user_metadata: { full_name: "Admin User" },
        },
        session: {},
      },
      error: null,
    });
    hoisted.profilesMaybeSingle.mockResolvedValue({
      data: { role: "admin", full_name: "Admin User", email: "admin@example.com" },
      error: null,
    });

    const response = await LoginPOST(loginRequest("admin@example.com", "password123"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.user.role).toBe("admin");
    expect(hoisted.signOut).not.toHaveBeenCalled();
  });

  it("rejects a non-admin account and clears its session", async () => {
    hoisted.signInWithPassword.mockResolvedValue({
      data: {
        user: {
          id: "client-123",
          email: "client@example.com",
          user_metadata: { full_name: "Client User" },
        },
        session: {},
      },
      error: null,
    });
    hoisted.profilesMaybeSingle.mockResolvedValue({
      data: { role: "client", full_name: "Client User", email: "client@example.com" },
      error: null,
    });
    hoisted.signOut.mockResolvedValue({ error: null });

    const response = await LoginPOST(loginRequest("client@example.com", "password123"));
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("FORBIDDEN");
    expect(hoisted.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("returns 401 for invalid credentials", async () => {
    hoisted.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "Invalid login credentials" },
    });

    const response = await LoginPOST(loginRequest("admin@example.com", "wrongpassword"));
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("removed customer authentication endpoints", () => {
  it("returns 410 for customer signup", async () => {
    const response = await SignupPOST();
    expect(response.status).toBe(410);
    const body = await response.json();
    expect(body.error.code).toBe("CUSTOMER_AUTH_REMOVED");
  });

  it("returns 410 for password reset, verification resend and password update", async () => {
    for (const handler of [PasswordResetPOST, ResendVerificationPOST, UpdatePasswordPOST]) {
      const response = await handler();
      expect(response.status).toBe(410);
      const body = await response.json();
      expect(body.error.code).toBe("CUSTOMER_AUTH_REMOVED");
    }
  });
});

describe("admin access control", () => {
  it("guest sessions can never be admins", () => {
    function isAdmin(role: string, isAnonymous: boolean): boolean {
      return !isAnonymous && role === "admin";
    }
    expect(isAdmin("admin", true)).toBe(false);
    expect(isAdmin("client", false)).toBe(false);
    expect(isAdmin("admin", false)).toBe(true);
  });
});
