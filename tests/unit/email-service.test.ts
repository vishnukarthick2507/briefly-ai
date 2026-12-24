import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

interface MockAdminClient {
  from: (table: string) => unknown;
}

const hoisted = vi.hoisted(() => ({
  client: null as MockAdminClient | null,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => hoisted.client),
}));

import { sendNotification } from "@/lib/email/service";
import { renderEmailTemplate } from "@/lib/email/templates";

type QueryResult = { data: unknown; error: { message: string } | null };

interface BuilderSpec {
  single?: QueryResult;
  maybeSingle?: QueryResult;
  then?: QueryResult;
  onInsert?: (payload: Record<string, unknown>) => void;
  onUpdate?: (payload: Record<string, unknown>) => void;
  onEq?: (column: string, value: unknown) => void;
}

function makeBuilder(spec: BuilderSpec = {}) {
  const builder: Record<string, unknown> = {};
  builder.insert = vi.fn((payload: Record<string, unknown>) => {
    spec.onInsert?.(payload);
    return builder;
  });
  builder.update = vi.fn((payload: Record<string, unknown>) => {
    spec.onUpdate?.(payload);
    return builder;
  });
  builder.select = vi.fn(() => builder);
  builder.eq = vi.fn((column: string, value: unknown) => {
    spec.onEq?.(column, value);
    return builder;
  });
  builder.single = vi.fn(() => Promise.resolve(spec.single ?? { data: null, error: null }));
  builder.maybeSingle = vi.fn(() => Promise.resolve(spec.maybeSingle ?? { data: null, error: null }));
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(spec.then ?? { data: null, error: null }).then(resolve, reject);
  return builder;
}

function mockAdmin(builders: unknown[]) {
  const queue = [...builders];
  const from = vi.fn(() => {
    const next = queue.shift();
    if (!next) throw new Error("Unexpected extra Supabase query in test");
    return next;
  });
  return { from };
}

function providerSuccess(messageId: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ id: messageId }),
    text: async () => "",
  };
}

function providerFailure(status: number, text: string) {
  return {
    ok: false,
    status,
    json: async () => ({}),
    text: async () => text,
  };
}

const ENV_KEYS = [
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "EMAIL_PROVIDER",
  "EMAIL_MAX_ATTEMPTS",
  "EMAIL_TIMEOUT_MS",
  "EMAIL_API_URL",
];

const originalEnv: Record<string, string | undefined> = {};

let fetchMock: ReturnType<typeof vi.fn>;

beforeAll(() => {
  for (const key of ENV_KEYS) originalEnv[key] = process.env[key];
});

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
  hoisted.client = null;
  fetchMock = vi.fn().mockRejectedValue(new Error("Unexpected network call"));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  hoisted.client = null;
});

afterAll(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

function configureProvider() {
  process.env.RESEND_API_KEY = "test-key";
  process.env.EMAIL_FROM = "noreply@test.local";
}

describe("sendNotification - successful delivery", () => {
  it("stores the record, sends through Resend and marks it sent", async () => {
    configureProvider();

    const inserts: Record<string, unknown>[] = [];
    const updates: Record<string, unknown>[] = [];
    const eqs: Array<{ column: string; value: unknown }> = [];

    hoisted.client = mockAdmin([
      makeBuilder({
        single: { data: { id: "notif-1", status: "pending" }, error: null },
        onInsert: (payload) => inserts.push(payload),
      }),
      makeBuilder({
        then: { data: null, error: null },
        onUpdate: (payload) => updates.push(payload),
        onEq: (column, value) => eqs.push({ column, value }),
      }),
    ]);
    fetchMock.mockResolvedValueOnce(providerSuccess("msg_123"));

    const result = await sendNotification({
      type: "submission_accepted",
      recipientEmail: "owner@example.com",
      recipientName: "Owner Name",
      userId: "user-1",
      projectId: "project-1",
      idempotencyKey: "submission:sub-1:decision",
      data: { projectTitle: "My Project", submissionVersion: 2 },
    });

    expect(result).toEqual({
      status: "sent",
      notificationId: "notif-1",
      providerMessageId: "msg_123",
    });

    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({
      user_id: "user-1",
      project_id: "project-1",
      type: "submission_accepted",
      recipient_email: "owner@example.com",
      status: "pending",
      provider: "resend",
      idempotency_key: "submission:sub-1:decision",
      subject: "Project accepted: My Project",
    });

    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      status: "sent",
      provider: "resend",
      provider_message_id: "msg_123",
      attempts: 3,
      last_error: null,
    });
    expect(eqs[0]).toEqual({ column: "id", value: "notif-1" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string; headers: Record<string, string>; body: string }];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer test-key");
    expect(init.headers["Idempotency-Key"]).toBe("submission:sub-1:decision");
    const body = JSON.parse(init.body);
    expect(body.from).toBe("noreply@test.local");
    expect(body.to).toEqual(["owner@example.com"]);
    expect(body.subject).toBe("Project accepted: My Project");
  });

  it("normalizes the stored recipient while forwarding the raw input to the provider", async () => {
    configureProvider();
    const inserts: Record<string, unknown>[] = [];

    hoisted.client = mockAdmin([
      makeBuilder({
        single: { data: { id: "notif-norm", status: "pending" }, error: null },
        onInsert: (payload) => inserts.push(payload),
      }),
      makeBuilder({ then: { data: null, error: null } }),
    ]);
    fetchMock.mockResolvedValueOnce(providerSuccess("msg_norm"));

    const result = await sendNotification({
      type: "account_verification",
      recipientEmail: "  Owner@Example.COM ",
      idempotencyKey: "verify:user-3",
    });

    expect(result).toEqual({
      status: "sent",
      notificationId: "notif-norm",
      providerMessageId: "msg_norm",
    });
    expect(inserts[0].recipient_email).toBe("owner@example.com");
    const body = JSON.parse((fetchMock.mock.calls[0] as [string, { body: string }])[1].body);
    expect(body.to).toEqual(["  Owner@Example.COM "]);
  });

  it("rejects an invalid recipient email before touching storage or network", async () => {
    hoisted.client = mockAdmin([]);

    const result = await sendNotification({
      type: "account_verification",
      recipientEmail: "not-an-email",
      idempotencyKey: "verify:user-1",
    });

    expect(result).toEqual({
      status: "failed",
      error: "A valid recipient email is required.",
    });
    expect(hoisted.client.from).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("sendNotification - duplicate idempotency keys", () => {
  it("returns duplicate and does not send when the existing record was sent", async () => {
    configureProvider();
    const updates: Record<string, unknown>[] = [];

    hoisted.client = mockAdmin([
      makeBuilder({
        single: {
          data: null,
          error: { message: 'duplicate key value violates unique constraint "email_notifications_idempotency_key_key"' },
        },
      }),
      makeBuilder({
        maybeSingle: { data: { id: "notif-existing", status: "sent" }, error: null },
      }),
    ]);

    const result = await sendNotification({
      type: "submission_confirmation",
      recipientEmail: "owner@example.com",
      idempotencyKey: "submission:sub-1:confirmation",
      data: { projectTitle: "My Project" },
    });

    expect(result).toEqual({ status: "duplicate", notificationId: "notif-existing" });
    expect(hoisted.client.from).toHaveBeenCalledTimes(2);
    expect(updates).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns duplicate and does not send when the existing record is pending", async () => {
    configureProvider();

    hoisted.client = mockAdmin([
      makeBuilder({
        single: {
          data: null,
          error: { message: 'duplicate key value violates unique constraint "email_notifications_idempotency_key_key"' },
        },
      }),
      makeBuilder({
        maybeSingle: { data: { id: "notif-pending", status: "pending" }, error: null },
      }),
    ]);

    const result = await sendNotification({
      type: "submission_confirmation",
      recipientEmail: "owner@example.com",
      idempotencyKey: "submission:sub-2:confirmation",
      data: { projectTitle: "My Project" },
    });

    expect(result).toEqual({ status: "duplicate", notificationId: "notif-pending" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("sendNotification - provider failures", () => {
  it("marks the notification failed and returns a safe failure result on HTTP 500", async () => {
    configureProvider();
    process.env.EMAIL_MAX_ATTEMPTS = "1";

    const updates: Record<string, unknown>[] = [];
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    hoisted.client = mockAdmin([
      makeBuilder({
        single: { data: { id: "notif-fail", status: "pending" }, error: null },
      }),
      makeBuilder({
        then: { data: null, error: null },
        onUpdate: (payload) => updates.push(payload),
      }),
    ]);
    fetchMock.mockResolvedValueOnce(providerFailure(500, "Internal server error"));

    const result = await sendNotification({
      type: "developer_feedback",
      recipientEmail: "owner@example.com",
      idempotencyKey: "feedback:sub-1",
      data: { projectTitle: "My Project", message: "Please clarify." },
    });

    expect(result.status).toBe("failed");
    expect(result.notificationId).toBe("notif-fail");
    expect(result.error).toContain("HTTP 500");

    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      status: "failed",
      provider: "resend",
      attempts: 1,
    });
    expect(updates[0].last_error).toContain("HTTP 500");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });

  it("records not_configured and makes no network request when provider credentials are missing", async () => {
    const updates: Record<string, unknown>[] = [];

    hoisted.client = mockAdmin([
      makeBuilder({
        single: { data: { id: "notif-nc", status: "pending" }, error: null },
      }),
      makeBuilder({
        then: { data: null, error: null },
        onUpdate: (payload) => updates.push(payload),
      }),
    ]);

    const result = await sendNotification({
      type: "account_verification",
      recipientEmail: "owner@example.com",
      idempotencyKey: "verify:user-2",
    });

    expect(result.status).toBe("not_configured");
    expect(result.notificationId).toBe("notif-nc");
    expect(result.error).toBe("Email provider credentials are not configured.");

    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      status: "not_configured",
      last_error: "Email provider credentials are not configured.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("renderEmailTemplate", () => {
  it("renders the admin_submission template and escapes HTML in user content", () => {
    const rendered = renderEmailTemplate("admin_submission", {
      projectTitle: "Admin Project",
      recipientName: '<script>alert("x")</script>',
    });

    expect(rendered.subject).toBe("New project submitted for review: Admin Project");
    expect(rendered.text).toContain("A new project brief has been submitted for developer review.");
    expect(rendered.html).toContain("Hello &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;,");
    expect(rendered.html).not.toContain("<script>");
  });

  it("renders the submission_confirmation template with title and version", () => {
    const rendered = renderEmailTemplate("submission_confirmation", {
      recipientName: "Sam",
      projectTitle: "Alpha",
      submissionVersion: 2,
    });

    expect(rendered.subject).toBe("Submission received: Alpha");
    expect(rendered.text).toContain("Hello Sam,");
    expect(rendered.text).toContain("version 2");
    expect(rendered.html).toContain("Hello Sam,");
  });
});

describe("sendNotification - idempotency", () => {
  it("never sends a second email for the same idempotency key", async () => {
    configureProvider();

    const inserts: Record<string, unknown>[] = [];
    const updates: Record<string, unknown>[] = [];
    let updateCalls = 0;

    hoisted.client = mockAdmin([
      // First call: new record, successful send.
      makeBuilder({
        single: { data: { id: "notif-1", status: "pending" }, error: null },
        onInsert: (payload) => inserts.push(payload),
      }),
      makeBuilder({
        then: { data: null, error: null },
        onUpdate: (payload) => {
          updateCalls += 1;
          updates.push(payload);
        },
      }),
      // Second call: duplicate key, existing record is sent.
      makeBuilder({
        single: {
          data: null,
          error: { message: 'duplicate key value violates unique constraint "email_notifications_idempotency_key_key"' },
        },
        onInsert: (payload) => inserts.push(payload),
      }),
      makeBuilder({
        maybeSingle: { data: { id: "notif-1", status: "sent" }, error: null },
      }),
    ]);

    fetchMock.mockResolvedValue(providerSuccess("msg_once"));

    const input = {
      type: "submission_confirmation" as const,
      recipientEmail: "owner@example.com",
      idempotencyKey: "submission:sub-1:confirmation",
      data: { projectTitle: "My Project" },
    };

    const first = await sendNotification(input);
    const second = await sendNotification(input);

    expect(first).toEqual({
      status: "sent",
      notificationId: "notif-1",
      providerMessageId: "msg_once",
    });
    expect(second).toEqual({ status: "duplicate", notificationId: "notif-1" });

    expect(inserts).toHaveLength(2);
    expect(inserts[0].idempotency_key).toBe("submission:sub-1:confirmation");
    expect(inserts[1].idempotency_key).toBe("submission:sub-1:confirmation");
    expect(updateCalls).toBe(1);
    expect(updates[0].status).toBe("sent");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
