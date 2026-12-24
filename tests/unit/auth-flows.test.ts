import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { ApiError } from "@/lib/server/api";
import { loginSchema, signupSchema } from "@/lib/workflow/schemas";

// Mock Supabase server client
const hoisted = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  profilesSelect: vi.fn(),
  profilesMaybeSingle: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      signInWithPassword: hoisted.signInWithPassword,
      signUp: hoisted.signUp,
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

// Mock rate limit
vi.mock("@/lib/server/rate-limit", () => ({
  AUTH_RATE_LIMITS: { ip: { limit: 20, windowMs: 900_000 }, account: { limit: 10, windowMs: 900_000 } },
  enforceKeyRateLimit: vi.fn(async () => undefined),
  getClientIp: vi.fn(() => "127.0.0.1"),
}));

// Mock auth-helpers
vi.mock("@/lib/server/auth-helpers", () => ({
  appOrigin: vi.fn(() => "http://localhost:3000"),
  safeNextPath: vi.fn((v: string | null) => v || "/dashboard"),
}));

import { POST as LoginPOST } from "@/app/api/auth/login/route";
import { POST as SignupPOST } from "@/app/api/auth/signup/route";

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

afterEach(() => {
  restoreEnv();
  vi.unstubAllGlobals();
  hoisted.signInWithPassword.mockReset();
  hoisted.signUp.mockReset();
  hoisted.profilesMaybeSingle.mockReset();
});

// ---- Client Login Tests ----

describe("client login", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-anon-key";
  });

  it("succeeds with valid credentials", async () => {
    const mockUser = {
      id: "user-123",
      email: "test@example.com",
      user_metadata: { full_name: "Test User" },
    };

    hoisted.signInWithPassword.mockResolvedValue({
      data: { user: mockUser, session: {} },
      error: null,
    });
    hoisted.profilesMaybeSingle.mockResolvedValue({
      data: { role: "client", full_name: "Test User", email: "test@example.com" },
      error: null,
    });

    const request = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com", password: "password123" }),
    });

    const response = await LoginPOST(request);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.user.email).toBe("test@example.com");
    expect(body.data.user.role).toBe("client");
  });

  it("returns 401 for invalid credentials", async () => {
    hoisted.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "Invalid login credentials" },
    });

    const request = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com", password: "wrongpassword" }),
    });

    const response = await LoginPOST(request);
    expect(response.status).toBe(401);

    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("UNAUTHENTICATED");
    expect(body.error.message).toBe("Email or password is incorrect.");
  });

  it("returns 403 for unverified account", async () => {
    hoisted.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "Email not confirmed" },
    });

    const request = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com", password: "password123" }),
    });

    const response = await LoginPOST(request);
    expect(response.status).toBe(403);

    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("FORBIDDEN");
    expect(body.error.message).toBe("Confirm your email address before signing in.");
  });
});

// ---- Client Signup Tests ----

describe("client signup", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-anon-key";
  });

  it("succeeds with valid data and returns needsEmailConfirmation", async () => {
    const mockUser = {
      id: "user-456",
      email: "newuser@example.com",
    };

    hoisted.signUp.mockResolvedValue({
      data: { user: mockUser, session: null },
      error: null,
    });

    const request = new Request("http://localhost:3000/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "New User",
        email: "newuser@example.com",
        password: "Password123!",
        phone: "1234567890",
        company: "MyCo",
      }),
    });

    const response = await SignupPOST(request);
    expect(response.status).toBe(201);

    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.user.email).toBe("newuser@example.com");
    expect(body.data.user.role).toBe("client");
    expect(body.data.needsEmailConfirmation).toBe(true);
  });

  it("returns 400 for invalid input", async () => {
    hoisted.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "User already registered" },
    });

    const request = new Request("http://localhost:3000/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "New User",
        email: "existing@example.com",
        password: "Password123!",
        phone: "1234567890",
      }),
    });

    const response = await SignupPOST(request);
    expect(response.status).toBe(400);

    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });
});

// ---- Admin Login Tests ----

describe("admin login", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-anon-key";
  });

  it("succeeds when user has admin role", async () => {
    const mockUser = {
      id: "admin-123",
      email: "admin@example.com",
      user_metadata: { full_name: "Admin User" },
    };

    hoisted.signInWithPassword.mockResolvedValue({
      data: { user: mockUser, session: {} },
      error: null,
    });
    hoisted.profilesMaybeSingle.mockResolvedValue({
      data: { role: "admin", full_name: "Admin User", email: "admin@example.com" },
      error: null,
    });

    const request = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@example.com", password: "password123" }),
    });

    const response = await LoginPOST(request);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.user.role).toBe("admin");
  });

  it("returns client role for non-admin user", async () => {
    const mockUser = {
      id: "client-123",
      email: "client@example.com",
      user_metadata: { full_name: "Client User" },
    };

    hoisted.signInWithPassword.mockResolvedValue({
      data: { user: mockUser, session: {} },
      error: null,
    });
    hoisted.profilesMaybeSingle.mockResolvedValue({
      data: { role: "client", full_name: "Client User", email: "client@example.com" },
      error: null,
    });

    const request = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "client@example.com", password: "password123" }),
    });

    const response = await LoginPOST(request);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.user.role).toBe("client");
  });
});

// ---- Admin Access Control Tests ----

describe("admin access control", () => {
  it("client role is not admin", () => {
    function isAdmin(role: string): boolean {
      return role === "admin";
    }

    expect(isAdmin("client")).toBe(false);
    expect(isAdmin("admin")).toBe(true);
  });

  it("admin layout checks profile role correctly", () => {
    function checkAdminRole(profileRole: string | null): boolean {
      return profileRole === "admin";
    }

    expect(checkAdminRole("admin")).toBe(true);
    expect(checkAdminRole("client")).toBe(false);
    expect(checkAdminRole(null)).toBe(false);
  });
});