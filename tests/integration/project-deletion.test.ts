import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertLocalSupabaseUrl,
  createServiceClient,
  createTestUser,
  getLocalSupabaseConfig,
  signIn,
  type LocalSupabaseConfig,
} from "../helpers/local";

/**
 * Project deletion tests for the owner delete policy + immutable submission
 * guards. These run only against the isolated local Supabase stack.
 */

let config: LocalSupabaseConfig;
let admin: SupabaseClient;
let ownerClient: SupabaseClient;
let otherClient: SupabaseClient;
let ownerId = "";
let otherId = "";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const owner = {
  email: `briefly-delete-owner-${suffix}@example.test`,
  password: "LocalTest123!",
  name: "Delete Owner",
};
const other = {
  email: `briefly-delete-other-${suffix}@example.test`,
  password: "LocalTest123!",
  name: "Delete Other",
};
const createdProjectIds: string[] = [];
const createdUserIds: string[] = [];

async function seedProject(ownerUserId: string, status: string, title: string): Promise<string> {
  const id = randomUUID();
  const { error } = await admin.from("projects").insert({
    id,
    user_id: ownerUserId,
    title,
    description: "Synthetic project for deletion integration tests.",
    industry: "SaaS & Technology",
    initial_idea: "I want a booking site for local classes with online payments and schedules.",
    status,
  });
  if (error) throw new Error(`seed project failed: ${error.message}`);
  createdProjectIds.push(id);
  return id;
}

async function seedBriefAndSubmission(projectId: string, ownerUserId: string): Promise<{ briefId: string; submissionId: string }> {
  const briefId = randomUUID();
  const brief = await admin.from("briefs").insert({
    id: briefId,
    project_id: projectId,
    version: 1,
    content: { executiveSummary: "Deletion test brief." },
    audit_status: "needs_review",
    audit_report: {},
    created_by: ownerUserId,
  });
  if (brief.error) throw new Error(`seed brief failed: ${brief.error.message}`);
  const submissionId = randomUUID();
  const submission = await admin.from("project_submissions").insert({
    id: submissionId,
    project_id: projectId,
    submitted_by: ownerUserId,
    brief_id: briefId,
    brief_version: 1,
    submission_version: 1,
    checklist: {},
    approval_snapshot: {},
    snapshot: {},
  });
  if (submission.error) throw new Error(`seed submission failed: ${submission.error.message}`);
  return { briefId, submissionId };
}

async function moveStatus(projectId: string, status: string): Promise<void> {
  const { error } = await admin.from("projects").update({ status }).eq("id", projectId);
  if (error) throw new Error(`move status to ${status} failed: ${error.message}`);
}

async function seedProjectWithSubmission(statusPath: string[], title: string): Promise<{ projectId: string; briefId: string; submissionId: string }> {
  const projectId = await seedProject(ownerId, "awaiting_client_review", title);
  const seeded = await seedBriefAndSubmission(projectId, ownerId);
  for (const status of statusPath) {
    await moveStatus(projectId, status);
  }
  return { projectId, ...seeded };
}

async function projectExists(projectId: string): Promise<boolean> {
  const { data } = await admin.from("projects").select("id").eq("id", projectId);
  return (data?.length ?? 0) === 1;
}

async function countForProject(table: string, projectId: string): Promise<number> {
  const { data, error } = await admin.from(table).select("id").eq("project_id", projectId);
  if (error) throw new Error(`${table} read failed: ${error.message}`);
  return data?.length ?? 0;
}

async function ownerDelete(projectId: string, client: SupabaseClient = ownerClient) {
  return client.from("projects").delete().eq("id", projectId).select("id");
}

describe("project deletion with immutable submissions", () => {
  beforeAll(async () => {
    config = getLocalSupabaseConfig();
    assertLocalSupabaseUrl(config.url);
    admin = createServiceClient(config);
    ownerId = await createTestUser(admin, owner);
    otherId = await createTestUser(admin, other);
    createdUserIds.push(ownerId, otherId);
    const signedOwner = await signIn(config, owner.email, owner.password);
    ownerClient = signedOwner.client;
    const signedOther = await signIn(config, other.email, other.password);
    otherClient = signedOther.client;
  });

  afterAll(async () => {
    if (admin) {
      // Service-role delete cascades child rows through the fixed guards.
      for (const projectId of createdProjectIds) {
        await admin.from("projects").delete().eq("id", projectId);
      }
      for (const userId of createdUserIds.reverse()) {
        await admin.auth.admin.deleteUser(userId);
      }
    }
  });

  it("lets the owner delete a draft project", async () => {
    const projectId = await seedProject(ownerId, "draft", "Delete draft project");
    const result = await ownerDelete(projectId);
    expect(result.error).toBeNull();
    expect(result.data?.map((row) => row.id)).toEqual([projectId]);
    expect(await projectExists(projectId)).toBe(false);
  });

  it("lets the owner delete a clarification_required project", async () => {
    const projectId = await seedProject(ownerId, "clarification_required", "Delete clarification project");
    const result = await ownerDelete(projectId);
    expect(result.error).toBeNull();
    expect(await projectExists(projectId)).toBe(false);
  });

  it("refuses owner deletion while the project is submitted_for_review", async () => {
    const { projectId, briefId, submissionId } = await seedProjectWithSubmission(
      ["submitted_for_review"],
      "Delete submitted project",
    );
    const result = await ownerDelete(projectId);
    expect(result.error).toBeNull();
    expect(result.data ?? []).toHaveLength(0);
    expect(await projectExists(projectId)).toBe(true);
    expect(await countForProject("briefs", projectId)).toBe(1);
    expect(await countForProject("project_submissions", projectId)).toBe(1);

    // Cleanup this frozen project with the service role.
    await admin.from("projects").delete().eq("id", projectId);
    expect(await admin.from("briefs").select("id").eq("id", briefId).then((r) => r.data?.length ?? 0)).toBe(0);
    expect(await admin.from("project_submissions").select("id").eq("id", submissionId).then((r) => r.data?.length ?? 0)).toBe(0);
  });

  it("lets the owner delete a rejected project that has a submission and brief", async () => {
    const { projectId, briefId, submissionId } = await seedProjectWithSubmission(
      ["submitted_for_review", "rejected"],
      "Delete rejected project",
    );
    const result = await ownerDelete(projectId);
    expect(result.error).toBeNull();
    expect(result.data?.map((row) => row.id)).toEqual([projectId]);
    expect(await projectExists(projectId)).toBe(false);
    expect(await countForProject("briefs", projectId)).toBe(0);
    expect(await countForProject("project_submissions", projectId)).toBe(0);
    expect(await admin.from("briefs").select("id").eq("id", briefId).then((r) => r.data?.length ?? 0)).toBe(0);
    expect(await admin.from("project_submissions").select("id").eq("id", submissionId).then((r) => r.data?.length ?? 0)).toBe(0);
  });

  it("lets the owner delete a developer_clarification_required project that has a submission", async () => {
    const { projectId } = await seedProjectWithSubmission(
      ["submitted_for_review", "developer_clarification_required"],
      "Delete developer clarification project",
    );
    const result = await ownerDelete(projectId);
    expect(result.error).toBeNull();
    expect(await projectExists(projectId)).toBe(false);
    expect(await countForProject("project_submissions", projectId)).toBe(0);
  });

  it("still blocks direct submission and brief changes while the project exists", async () => {
    const { projectId, briefId, submissionId } = await seedProjectWithSubmission(
      ["submitted_for_review", "rejected"],
      "Immutable records project",
    );

    // Direct submission DELETE must still be blocked.
    const deleteSubmission = await admin.from("project_submissions").delete().eq("id", submissionId);
    expect(deleteSubmission.error?.message ?? "").toMatch(/SUBMISSIONS_IMMUTABLE/);

    // Key submission fields must stay immutable.
    const updateSubmission = await admin
      .from("project_submissions")
      .update({ snapshot: { tampered: true } })
      .eq("id", submissionId);
    expect(updateSubmission.error?.message ?? "").toMatch(/SUBMISSIONS_IMMUTABLE/);

    // Direct brief DELETE and UPDATE must still be blocked by the submission guard.
    const deleteBrief = await admin.from("briefs").delete().eq("id", briefId);
    expect(deleteBrief.error?.message ?? "").toMatch(/IMMUTABLE_SUBMITTED_BRIEF|PROJECT_FROZEN/);
    const updateBrief = await admin
      .from("briefs")
      .update({ content: { executiveSummary: "Tampered brief." } })
      .eq("id", briefId);
    expect(updateBrief.error?.message ?? "").toMatch(/IMMUTABLE_SUBMITTED_BRIEF|PROJECT_FROZEN/);

    // Rows are still intact, and the owner can still delete the whole project.
    expect(await countForProject("briefs", projectId)).toBe(1);
    expect(await countForProject("project_submissions", projectId)).toBe(1);
    const result = await ownerDelete(projectId);
    expect(result.error).toBeNull();
    expect(await projectExists(projectId)).toBe(false);
  });

  it("does not let a non-owner member delete a rejected project", async () => {
    const { projectId } = await seedProjectWithSubmission(
      ["submitted_for_review", "rejected"],
      "Non-owner delete project",
    );
    const memberInsert = await admin.from("project_members").insert({
      project_id: projectId,
      user_id: otherId,
      role: "editor",
    });
    expect(memberInsert.error).toBeNull();

    const result = await ownerDelete(projectId, otherClient);
    expect(result.error).toBeNull();
    expect(result.data ?? []).toHaveLength(0);
    expect(await projectExists(projectId)).toBe(true);

    // The real owner can still delete it.
    const ownerResult = await ownerDelete(projectId);
    expect(ownerResult.error).toBeNull();
    expect(await projectExists(projectId)).toBe(false);
  });
});
