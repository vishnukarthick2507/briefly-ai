import { afterEach, describe, expect, it } from "vitest";
import { appOrigin, safeNextPath } from "@/lib/server/auth-helpers";

const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

afterEach(() => {
  if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
});

describe("safeNextPath", () => {
  it("accepts local absolute paths", () => {
    expect(safeNextPath("/admin/notifications")).toBe("/admin/notifications");
    expect(safeNextPath("/projects/123?tab=brief")).toBe("/projects/123?tab=brief");
  });

  it("defaults to the dashboard for unsafe values", () => {
    expect(safeNextPath(null)).toBe("/dashboard");
    expect(safeNextPath("")).toBe("/dashboard");
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("//evil.example")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(safeNextPath("javascript:alert(1)")).toBe("/dashboard");
  });
});

describe("appOrigin", () => {
  it("uses NEXT_PUBLIC_APP_URL when configured", () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000/";
    const request = new Request("http://127.0.0.1:3100/api/auth/google");
    expect(appOrigin(request)).toBe("http://localhost:3000");
  });

  it("derives the origin from request headers for local hosts", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    const request = new Request("http://127.0.0.1:3100/api/auth/google", {
      headers: { host: "127.0.0.1:3100" },
    });
    expect(appOrigin(request)).toBe("http://127.0.0.1:3100");
  });
});
