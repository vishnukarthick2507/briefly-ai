import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Local email notification verification.
 *
 * Safety:
 * - The notification flow (notifyProjectSubmitted) runs against an in-memory
 *   fake database with ONLY synthetic profiles, and a mocked global fetch.
 *   It never touches the local shared database or the real Resend API.
 * - Local Supabase is used only for schema/RLS/persistence checks with
 *   dedicated LOCAL_EMAIL_TEST_ synthetic records.
 * - Real provider credentials from .env.local are overridden by dummy values
 *   before any helper loads .env.local.
 */

const hoisted = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => hoisted.client),
}));

import { notifyProjectSubmitted } from "@/lib/server/notifications";
import {
  createServiceClient,
  createTestUser,
  deleteTestUsers,
  getLocalSupabaseConfig,
  signIn,
} from "../helpers/local";

const DUMMY_PROVIDER_ENV: Record<string, string> = {
  RESEND_API_KEY: "local-email-test-key",
  EMAIL_FROM: "LOCAL_EMAIL_TEST_ <noreply@example.test>",
  EMAIL_PROVIDER: "resend",
  EMAIL_API_URL: "https://email.invalid.test/send",
  EMAIL_MAX_ATTEMPTS: "1",
  EMAIL_TIMEOUT_MS: "1000",
};

const savedEnv: Record<string, string | undefined> = {};
for (const [key, value] of Object.entries(DUMMY_PROVIDER_ENV)) {
  savedEnv[key] = process.env[key];
  process.env[key] = value;
}

function configureDummyProvider(): void {
  for (const [key, value] of Object.entries(DUMMY_PROVIDER_ENV)) {
    process.env[key] = value;
  }
}

interface Row {
  id?: string;
  user_id?: string | null;
  project_id?: string | null;
  type?: string;
  recipient_email?: string;
  recipient_name?: string | null;
  subject?: string;
  status?: string;
  provider?: string;
  provider_message_id?: string | null;
  attempts?: number;
  last_error?: string | null;
  idempotency_key?: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
  sent_at?: string | null;
  [key: string]: unknown;
}

interface FakeDb {
  profiles: Row[];
  email_notifications: Row[];
  seq: number;
}

function createFakeDb(profiles: Row[]): FakeDb {
  return { profiles, email_notifications: [], seq: 0 };
}

function fakeAdmin(db: FakeDb) {
  function tableQuery(table: keyof Omit<FakeDb, "seq">) {
    const state: { op: "select" | "insert" | "update"; filters: Array<[string, unknown]>; payload: Row } = {
      op: "select",
      filters: [],
      payload: {},
    };
    const builder: Record<string, unknown> = {};

    const execute = () => {
      const rows = db[table];
      if (state.op === "insert") {
        if (table === "email_notifications") {
          const duplicate = rows.some(
            (row) => row.idempotency_key === state.payload.idempotency_key,
          );
          if (duplicate) {
            return {
              data: null,
              error: {
                message:
                  'duplicate key value violates unique constraint "email_notifications_idempotency_key_key"',
              },
            };
          }
        }
        db.seq += 1;
        const row: Row = {
          id: `${table}-${db.seq}`,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...state.payload,
        };
        rows.push(row);
        return { data: row, error: null };
      }
      const matched = rows.filter((row) =>
        state.filters.every(([column, value]) => row[column] === value),
      );
      if (state.op === "update") {
        for (const row of matched) Object.assign(row, state.payload);
        return { data: null, error: null };
      }
      return { data: matched, error: null };
    };

    builder.select = () => builder;
    builder.insert = (payload: Row) => {
      state.op = "insert";
      state.payload = payload;
      return builder;
    };
    builder.update = (payload: Row) => {
      state.op = "update";
      state.payload = payload;
      return builder;
    };
    builder.eq = (column: string, value: unknown) => {
      state.filters.push([column, value]);
      return builder;
    };
    const firstRow = (data: Row | Row[] | null): Row | null => {
      if (Array.isArray(data)) return data[0] ?? null;
      return data;
    };
    builder.maybeSingle = () => {
      if (state.op === "insert") return Promise.resolve(execute());
      const result = execute();
      if (result.error) return Promise.resolve(result);
      return Promise.resolve({ data: firstRow(result.data), error: null });
    };
    builder.single = () => {
      if (state.op === "insert") return Promise.resolve(execute());
      const result = execute();
      if (result.error) return Promise.resolve(result);
      const row = firstRow(result.data);
      return Promise.resolve({
        data: row,
        error: row ? null : { message: "no rows" },
      });
    };
    builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
      // Inserts are terminated with single(); selects/updates can be awaited directly.
      return Promise.resolve(execute()).then(resolve, reject);
    };
    return builder;
  }
  return { from: (table: string) => tableQuery(table as keyof Omit<FakeDb, "seq">) };
}

function successResponse(id: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ id }),
    text: async () => "",
  };
}

const CLIENT = {
  id: "user-client",
  full_name: "LOCAL_EMAIL_TEST_ Client",
  email: "client-email-test@example.test",
  role: "client",
};
const ADMIN_1 = {
  id: "user-admin-1",
  full_name: "LOCAL_EMAIL_TEST_ Admin One",
  email: "admin-email-test@example.test",
  role: "admin",
};
const ADMIN_2 = {
  id: "user-admin-2",
  full_name: "LOCAL_EMAIL_TEST_ Admin Two",
  email: "admin2-email-test@example.test",
  role: "admin",
};
const DEVELOPER = {
  id: "user-developer",
  full_name: "LOCAL_EMAIL_TEST_ Developer",
  email: "developer-email-test@example.test",
  role: "developer",
};

const submissionInput = {
  projectId: "project-local",
  projectTitle: "LOCAL_EMAIL_TEST_ Project",
  ownerId: CLIENT.id,
  developerId: DEVELOPER.id,
  submissionId: "submission-local-1",
  submissionVersion: 1,
};

describe("email notification flow harness (mocked provider and storage)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    configureDummyProvider();
    let count = 0;
    fetchMock = vi.fn(async () => {
      count += 1;
      return successResponse(`LOCAL_EMAIL_TEST_msg_${count}`);
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    hoisted.client = null;
  });

  it("creates correct notifications for synthetic client, developer and every synthetic admin", async () => {
    const db = createFakeDb([CLIENT, ADMIN_1, ADMIN_2, DEVELOPER]);
    hoisted.client = fakeAdmin(db);

    await notifyProjectSubmitted(submissionInput);

    expect(db.email_notifications).toHaveLength(4);

    const byType = (type: string) => db.email_notifications.filter((row) => row.type === type);
    expect(byType("submission_confirmation")).toHaveLength(1);
    expect(byType("developer_review_assignment")).toHaveLength(1);
    expect(byType("admin_submission")).toHaveLength(2);

    const confirmation = byType("submission_confirmation")[0];
    expect(confirmation).toMatchObject({
      user_id: CLIENT.id,
      project_id: submissionInput.projectId,
      recipient_email: CLIENT.email,
      status: "sent",
      provider: "resend",
      idempotency_key: "submission:submission-local-1:confirmation",
      subject: "Submission received: LOCAL_EMAIL_TEST_ Project",
    });
    expect(confirmation.metadata).toMatchObject({
      templateData: {
        recipientName: CLIENT.full_name,
        projectTitle: "LOCAL_EMAIL_TEST_ Project",
        submissionVersion: 1,
      },
    });

    const developer = byType("developer_review_assignment")[0];
    expect(developer).toMatchObject({
      user_id: DEVELOPER.id,
      recipient_email: DEVELOPER.email,
      idempotency_key: "submission:submission-local-1:developer",
      subject: "Project assigned for review: LOCAL_EMAIL_TEST_ Project",
      status: "sent",
    });

    const adminRows = byType("admin_submission");
    expect(adminRows.map((row) => row.recipient_email).sort()).toEqual(
      [ADMIN_1.email, ADMIN_2.email].sort(),
    );
    expect(adminRows.map((row) => row.idempotency_key).sort()).toEqual(
      [
        `submission:submission-local-1:admin:${ADMIN_1.id}`,
        `submission:submission-local-1:admin:${ADMIN_2.id}`,
      ].sort(),
    );
    for (const adminRow of adminRows) {
      expect(adminRow.subject).toBe(
        "New project submitted for review: LOCAL_EMAIL_TEST_ Project",
      );
      expect(adminRow.status).toBe("sent");
      expect(adminRow.metadata?.templateData).toMatchObject({
        projectTitle: "LOCAL_EMAIL_TEST_ Project",
        submissionVersion: 1,
      });
    }

    // Every row is persisted with provider message id and sent timestamp.
    for (const row of db.email_notifications) {
      expect(row.status).toBe("sent");
      expect(row.provider_message_id).toMatch(/^LOCAL_EMAIL_TEST_msg_/);
      expect(row.sent_at).toBeTruthy();
      expect(row.last_error ?? null).toBeNull();
    }

    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const call of fetchMock.mock.calls as Array<[string, { body: string }]>) {
      expect(call[0]).toBe("https://email.invalid.test/send");
      const body = JSON.parse(call[1].body);
      expect(body.to).toHaveLength(1);
      expect(body.to[0]).toMatch(/@example\.test$/);
    }
  });

  it("does not send duplicate emails for a repeated submission notification", async () => {
    const db = createFakeDb([CLIENT, ADMIN_1, ADMIN_2, DEVELOPER]);
    hoisted.client = fakeAdmin(db);

    await notifyProjectSubmitted(submissionInput);
    expect(db.email_notifications).toHaveLength(4);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    await notifyProjectSubmitted(submissionInput);

    expect(db.email_notifications).toHaveLength(4);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const row of db.email_notifications) {
      expect(row.status).toBe("sent");
    }
  });

  it("handles provider failure safely and persists failed status", async () => {
    const db = createFakeDb([CLIENT, ADMIN_1, ADMIN_2, DEVELOPER]);
    hoisted.client = fakeAdmin(db);
    fetchMock.mockImplementation(async () => ({
      ok: false,
      status: 500,
      json: async () => ({}),
      text: async () => "synthetic provider failure",
    }));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(notifyProjectSubmitted(submissionInput)).resolves.toBeUndefined();

    expect(db.email_notifications).toHaveLength(4);
    for (const row of db.email_notifications) {
      expect(row.status).toBe("failed");
      expect(String(row.last_error)).toContain("HTTP 500");
      expect(row.sent_at ?? null).toBeNull();
      expect(row.provider_message_id ?? null).toBeNull();
    }
    expect(fetchMock).toHaveBeenCalledTimes(4);
    errorSpy.mockRestore();
  });

  it("records not_configured and makes no provider request when provider credentials are missing", async () => {
    const db = createFakeDb([CLIENT, ADMIN_1, ADMIN_2, DEVELOPER]);
    hoisted.client = fakeAdmin(db);
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;

    await notifyProjectSubmitted(submissionInput);

    expect(db.email_notifications).toHaveLength(4);
    for (const row of db.email_notifications) {
      expect(row.status).toBe("not_configured");
      expect(row.last_error).toContain("not configured");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("local Supabase email_notifications schema, persistence and RLS", () => {
  let config: ReturnType<typeof getLocalSupabaseConfig>;
  let service: SupabaseClient;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = randomUUID();
  const createdUserIds: string[] = [];

  const clientEmail = `local-email-test-client-${suffix}@example.test`;
  const adminEmail = `local-email-test-admin-${suffix}@example.test`;
  const developerEmail = `local-email-test-developer-${suffix}@example.test`;

  let clientId = "";
  let adminId = "";
  let developerId = "";
  let projectId = "";
  let notificationId = "";
  let clientSession: SupabaseClient;
  let adminSession: SupabaseClient;
  let developerSession: SupabaseClient;

  beforeAll(async () => {
    config = getLocalSupabaseConfig();
    const parsed = new URL(config.url);
    expect(parsed.port).toBe("54321");
    expect(["127.0.0.1", "localhost"]).toContain(parsed.hostname);
    service = createServiceClient(config);

    // Table and columns exist locally.
    const { error: schemaError } = await service
      .from("email_notifications")
      .select(
        "id, user_id, project_id, type, recipient_email, recipient_name, subject, status, provider, provider_message_id, attempts, last_error, idempotency_key, metadata, created_at, updated_at, sent_at",
      )
      .limit(1);
    if (schemaError) throw new Error(`email_notifications schema check failed: ${schemaError.message}`);

    clientId = await createTestUser(service, {
      email: clientEmail,
      password,
      name: "LOCAL_EMAIL_TEST_ Client",
    });
    adminId = await createTestUser(service, {
      email: adminEmail,
      password,
      name: "LOCAL_EMAIL_TEST_ Admin",
    });
    developerId = await createTestUser(service, {
      email: developerEmail,
      password,
      name: "LOCAL_EMAIL_TEST_ Developer",
    });
    createdUserIds.push(clientId, adminId, developerId);

    const adminRole = await service
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", adminId)
      .select("id, role")
      .single();
    if (adminRole.error || adminRole.data?.role !== "admin") {
      throw new Error(`Could not set synthetic admin role: ${adminRole.error?.message ?? "unknown"}`);
    }
    const developerRole = await service
      .from("profiles")
      .update({ role: "developer" })
      .eq("id", developerId)
      .select("id, role")
      .single();
    if (developerRole.error || developerRole.data?.role !== "developer") {
      throw new Error(
        `Could not set synthetic developer role: ${developerRole.error?.message ?? "unknown"}`,
      );
    }

    const project = await service
      .from("projects")
      .insert({
        id: randomUUID(),
        user_id: clientId,
        title: "LOCAL_EMAIL_TEST_ Project",
        description: "LOCAL_EMAIL_TEST_ synthetic project for email verification.",
        industry: "Testing",
        initial_idea: "LOCAL_EMAIL_TEST_ initial idea",
        status: "draft",
      })
      .select("id")
      .single();
    if (project.error || !project.data?.id) {
      throw new Error(`Could not create synthetic project: ${project.error?.message ?? "unknown"}`);
    }
    projectId = project.data.id as string;

    clientSession = (await signIn(config, clientEmail, password)).client;
    adminSession = (await signIn(config, adminEmail, password)).client;
    developerSession = (await signIn(config, developerEmail, password)).client;
  });

  afterAll(async () => {
    if (service) {
      if (projectId) {
        await service.from("email_notifications").delete().eq("project_id", projectId);
        await service.from("projects").delete().eq("id", projectId);
      }
      if (notificationId) {
        await service.from("email_notifications").delete().eq("id", notificationId);
      }
      await deleteTestUsers(service, createdUserIds);
    }
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("stores a synthetic notification and enforces the unique idempotency key", async () => {
    const idempotencyKey = `LOCAL_EMAIL_TEST_${suffix}:submission:confirmation`;
    const insert = await service
      .from("email_notifications")
      .insert({
        user_id: clientId,
        project_id: projectId,
        type: "submission_confirmation",
        recipient_email: clientEmail,
        recipient_name: "LOCAL_EMAIL_TEST_ Client",
        subject: "Submission received: LOCAL_EMAIL_TEST_ Project",
        status: "pending",
        provider: "resend",
        idempotency_key: idempotencyKey,
        metadata: { templateData: { projectTitle: "LOCAL_EMAIL_TEST_ Project" } },
      })
      .select("id, status, idempotency_key")
      .single();

    expect(insert.error).toBeNull();
    expect(insert.data?.status).toBe("pending");
    expect(insert.data?.idempotency_key).toBe(idempotencyKey);
    notificationId = insert.data!.id as string;

    const duplicate = await service
      .from("email_notifications")
      .insert({
        user_id: clientId,
        project_id: projectId,
        type: "submission_confirmation",
        recipient_email: clientEmail,
        subject: "LOCAL_EMAIL_TEST_ duplicate",
        status: "pending",
        idempotency_key: idempotencyKey,
      })
      .select("id")
      .single();
    expect(duplicate.error).not.toBeNull();
    expect(duplicate.error?.code === "23505" || /duplicate key/i.test(duplicate.error?.message ?? "")).toBe(
      true,
    );
  });

  it("persists sent and failed statuses and rejects invalid status", async () => {
    const sentAt = new Date().toISOString();
    const sent = await service
      .from("email_notifications")
      .update({
        status: "sent",
        provider: "resend",
        provider_message_id: "LOCAL_EMAIL_TEST_msg_1",
        attempts: 1,
        last_error: null,
        sent_at: sentAt,
      })
      .eq("id", notificationId);
    expect(sent.error).toBeNull();

    const { data: sentRow } = await service
      .from("email_notifications")
      .select("status, provider_message_id, attempts, sent_at, last_error")
      .eq("id", notificationId)
      .maybeSingle();
    expect(sentRow).toMatchObject({
      status: "sent",
      provider_message_id: "LOCAL_EMAIL_TEST_msg_1",
      attempts: 1,
      last_error: null,
    });
    expect(sentRow?.sent_at).toBeTruthy();

    const failed = await service
      .from("email_notifications")
      .update({ status: "failed", last_error: "LOCAL_EMAIL_TEST provider failure" })
      .eq("id", notificationId);
    expect(failed.error).toBeNull();

    const { data: failedRow } = await service
      .from("email_notifications")
      .select("status, last_error")
      .eq("id", notificationId)
      .maybeSingle();
    expect(failedRow).toMatchObject({
      status: "failed",
      last_error: "LOCAL_EMAIL_TEST provider failure",
    });

    const invalid = await service
      .from("email_notifications")
      .update({ status: "bogus" })
      .eq("id", notificationId);
    expect(invalid.error).not.toBeNull();

    const { data: afterInvalid } = await service
      .from("email_notifications")
      .select("status")
      .eq("id", notificationId)
      .maybeSingle();
    expect(afterInvalid?.status).toBe("failed");
  });

  it("lets the synthetic admin read notifications while client and developer see none", async () => {
    const columns =
      "id, type, recipient_email, subject, status, provider, attempts, last_error, project_id, created_at, sent_at";

    const adminRead = await adminSession
      .from("email_notifications")
      .select(columns)
      .eq("id", notificationId);
    expect(adminRead.error).toBeNull();
    expect(adminRead.data).toHaveLength(1);
    expect(adminRead.data?.[0]?.id).toBe(notificationId);
    expect(adminRead.data?.[0]?.type).toBe("submission_confirmation");
    expect(adminRead.data?.[0]?.project_id).toBe(projectId);

    const clientRead = await clientSession
      .from("email_notifications")
      .select(columns)
      .eq("id", notificationId);
    expect(clientRead.error).toBeNull();
    expect(clientRead.data).toHaveLength(0);

    const developerRead = await developerSession
      .from("email_notifications")
      .select(columns)
      .eq("id", notificationId);
    expect(developerRead.error).toBeNull();
    expect(developerRead.data).toHaveLength(0);
  });
});
