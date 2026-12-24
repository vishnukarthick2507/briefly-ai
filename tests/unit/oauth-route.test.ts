import { afterEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { signInWithOAuth: hoisted.signInWithOAuth },
  })),
}));

vi.mock("@/lib/server/rate-limit", () => ({
  AUTH_RATE_LIMITS: { ip: { limit: 20, windowMs: 900_000 }, account: { limit: 10, windowMs: 900_000 } },
  enforceKeyRateLimit: vi.fn(async () => undefined),
  getClientIp: vi.fn(() => "127.0.0.1"),
}));

import { GET } from "@/app/api/auth/google/route";

const originalEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  app: process.env.NEXT_PUBLIC_APP_URL,
};

function restoreEnv() {
  if (originalEnv.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalEnv.url;
  if (originalEnv.key === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalEnv.key;
  if (originalEnv.app === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = originalEnv.app;
}

afterEach(() => {
  restoreEnv();
  vi.unstubAllGlobals();
  hoisted.signInWithOAuth.mockReset();
});

function mockSettings(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

describe("GET /api/auth/google", () => {
  it("returns 503 when local Google provider is disabled", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-anon-key";
    delete process.env.NEXT_PUBLIC_APP_URL;
    mockSettings({ external: { google: false } });

    const response = await GET(new Request("http://127.0.0.1:3100/api/auth/google"));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("CONFIGURATION_ERROR");
    expect(hoisted.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("builds a local authorization URL with a validated callback redirect", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-anon-key";
    delete process.env.NEXT_PUBLIC_APP_URL;
    mockSettings({ external: { google: true } });
    hoisted.signInWithOAuth.mockImplementation(async (input: {
      provider: string;
      options: { redirectTo: string; skipBrowserRedirect: boolean };
    }) => ({
      data: {
        url: `http://127.0.0.1:54321/auth/v1/authorize?provider=${input.provider}&redirect_to=${encodeURIComponent(input.options.redirectTo)}`,
      },
      error: null,
    }));

    const response = await GET(
      new Request("http://127.0.0.1:3100/api/auth/google?next=%2Fadmin%2Fnotifications", {
        headers: { host: "127.0.0.1:3100" },
      }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.url).toContain("http://127.0.0.1:54321/auth/v1/authorize");
    expect(body.data.url).toContain("provider=google");
    expect(hoisted.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "http://127.0.0.1:3100/auth/callback?next=%2Fadmin%2Fnotifications",
        skipBrowserRedirect: true,
      },
    });
  });

  it("rejects an external next value and falls back to the dashboard", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-anon-key";
    delete process.env.NEXT_PUBLIC_APP_URL;
    mockSettings({ external: { google: true } });
    hoisted.signInWithOAuth.mockResolvedValue({
      data: { url: "http://127.0.0.1:54321/auth/v1/authorize?provider=google" },
      error: null,
    });

    const response = await GET(
      new Request("http://127.0.0.1:3100/api/auth/google?next=%2F%2Fevil.example", {
        headers: { host: "127.0.0.1:3100" },
      }),
    );
    expect(response.status).toBe(200);
    expect(hoisted.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "http://127.0.0.1:3100/auth/callback?next=%2Fdashboard",
        skipBrowserRedirect: true,
      },
    });
  });
});
