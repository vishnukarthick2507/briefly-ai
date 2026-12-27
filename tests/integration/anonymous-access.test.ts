import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError } from "@/lib/ai/ai-client";
import { runAnalysisForProject } from "@/lib/server/analysis-runner";
import {
  assertLocalSupabaseUrl,
  createAnonClient,
  createServiceClient,
  createTestUser,
  deleteTestUsers,
  getLocalSupabaseConfig,
  signIn,
  type LocalSupabaseConfig,
} from "../helpers/local";
import { createMockAiClient, pipelineHandlers } from "../unit/fixtures";

let config: LocalSupabaseConfig;
let service: SupabaseClient;
let guestA: SupabaseClient;
let guestB: SupabaseClient;
let adminUserClient: SupabaseClient;
let developerUserClient: SupabaseClient;
let guestAId = "";
let guestBId = "";
let adminUserId = "";
let developerUserId = "";
const createdUserIds: string[] = [];
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const adminEmail = `briefly-anon-admin-${suffix}@example.test`;
const developerEmail = `briefly-anon-developer-${suffix}@example.test`;

async function signInGuest(): Promise<{ client: SupabaseClient; userId: string }> {
  const client = createAnonClient(config);
  const { data, error } = await client.auth.signInAnonymously({
    options: { data: { full_name: "Guest user" } },
  });
  if (error || !data.user) {
    throw new Error(`anonymous sign-in failed: ${error?.message ?? "no user"}`);
  }
  return { client, userId: data.user.id };
}

async function createDraftProject(client: SupabaseClient, userId: string, title: string): Promise<string> {
  const id = randomUUID();
  const { error } = await client.from("projects").insert({
    id,
    user_id: userId,
    title,
    description: "Anonymous integration test project.",
    industry: "Food delivery",
    initial_idea: "I want to build an online food delivery application.",
    status: "draft",
  });
  if (error) throw new Error(`anonymous project insert failed: ${error.message}`);
  return id;
}

describe("anonymous customer access on local Supabase", () => {
  beforeAll(async () => {
    config = getLocalSupabaseConfig();
    assertLocalSupabaseUrl(config.url);
    service = createServiceClient(config);

    const a = await signInGuest();
    guestA = a.client;
    guestAId = a.userId;
    const b = await signInGuest();
    guestB = b.client;
    guestBId = b.userId;
    createdUserIds.push(guestAId, guestBId);

    adminUserId = await createTestUser(service, {
      email: adminEmail,
      password: "LocalTest123!",
      name: "Anon Test Admin",
    });
    createdUserIds.push(adminUserId);
    const promoted = await service.from("profiles").update({ role: "admin" }).eq("id", adminUserId);
    if (promoted.error) throw new Error(`admin promotion failed: ${promoted.error.message}`);
    adminUserClient = (await signIn(config, adminEmail, "LocalTest123!")).client;

    developerUserId = await createTestUser(service, {
      email: developerEmail,
      password: "LocalTest123!",
      name: "Anon Test Developer",
    });
    createdUserIds.push(developerUserId);
    const promotedDeveloper = await service
      .from("profiles")
      .update({ role: "developer" })
      .eq("id", developerUserId);
    if (promotedDeveloper.error) {
      throw new Error(`developer promotion failed: ${promotedDeveloper.error.message}`);
    }
    developerUserClient = (await signIn(config, developerEmail, "LocalTest123!")).client;
  });

  afterAll(async () => {
    if (service) await deleteTestUsers(service, createdUserIds);
  });

  it("creates an invisible guest session with a client profile and no email", async () => {
    const { data: userData } = await guestA.auth.getUser();
    expect(userData.user?.id).toBe(guestAId);
    expect((userData.user as { is_anonymous?: boolean } | null)?.is_anonymous).toBe(true);

    const { data: profile, error } = await guestA
      .from("profiles")
      .select("full_name, email, role")
      .eq("id", guestAId)
      .maybeSingle();
    expect(error).toBeNull();
    expect(profile?.role).toBe("client");
    expect(profile?.full_name).toBe("Guest user");
    expect(profile?.email).toBe("");
  });

  it("lets a guest create a project and persists it after a fresh session read", async () => {
    const projectId = await createDraftProject(guestA, guestAId, "Guest project persistence");
    const { data: row, error } = await guestA
      .from("projects")
      .select("id, user_id, title")
      .eq("id", projectId)
      .maybeSingle();
    expect(error).toBeNull();
    expect(row?.id).toBe(projectId);
    expect(row?.user_id).toBe(guestAId);

    // The owner membership trigger makes the project visible to its guest only.
    const { data: member } = await guestA
      .from("project_members")
      .select("role")
      .eq("project_id", projectId)
      .eq("user_id", guestAId)
      .maybeSingle();
    expect(member?.role).toBe("owner");
  });

  it("isolates guest projects and child records from another guest", async () => {
    const projectId = await createDraftProject(guestA, guestAId, "Guest isolation project");

    const foreign = await guestB.from("projects").select("id").eq("id", projectId).maybeSingle();
    expect(foreign.error).toBeNull();
    expect(foreign.data).toBeNull();

    // A foreign guest cannot update or delete the project.
    const foreignUpdate = await guestB
      .from("projects")
      .update({ title: "Hijacked guest project" })
      .eq("id", projectId)
      .select("id");
    expect(foreignUpdate.data ?? []).toEqual([]);
    const foreignDelete = await guestB
      .from("projects")
      .delete()
      .eq("id", projectId)
      .select("id");
    expect(foreignDelete.data ?? []).toEqual([]);
    const { data: stillOwned } = await service
      .from("projects")
      .select("id, title")
      .eq("id", projectId)
      .single();
    expect(stillOwned).toMatchObject({ id: projectId, title: "Guest isolation project" });

    const foreignInsert = await guestB.from("requirements").insert({
      project_id: projectId,
      code: "REQ-999",
      title: "Injected requirement",
      description: "Another guest must not write here.",
      category: "functional",
      status: "unclear",
      evidence: "none",
      source_type: "analyst",
      priority: "low",
    });
    expect(foreignInsert.error).not.toBeNull();

    const foreignAnalysis = await guestB.rpc("apply_analysis_results", {
      p_project_id: projectId,
      p_requirements: [],
      p_gaps: [],
      p_questions: [],
      p_analysis_context: {},
      p_next_status: "clarification_required",
    });
    expect(foreignAnalysis.error).not.toBeNull();

    const foreignSubmit = await guestB.rpc("submit_project_for_review", {
      p_project_id: projectId,
      p_checklist: {},
    });
    expect(foreignSubmit.error).not.toBeNull();

    // Protected tables return no rows to a foreign guest.
    for (const table of ["project_messages", "internal_team_messages", "audit_events"]) {
      const { data } = await guestB.from(table).select("*").eq("project_id", projectId);
      expect(data ?? []).toEqual([]);
    }

    // Creating a project for another user's id is blocked by RLS.
    const spoofed = await guestB.from("projects").insert({
      id: randomUUID(),
      user_id: guestAId,
      title: "Spoofed owner",
      description: "Must fail.",
      industry: "Food delivery",
      initial_idea: "Spoofed.",
      status: "draft",
    });
    expect(spoofed.error).not.toBeNull();
  });

  it("runs the real four-agent analysis pipeline and persists results for a guest", async () => {
    const projectId = await createDraftProject(guestA, guestAId, "Guest AI analysis");
    const mockClient = createMockAiClient(pipelineHandlers());
    const input = {
      title: "Guest AI analysis",
      description: "An online food delivery application for local restaurants.",
      industry: "Food delivery",
      initialIdea: "I want to build an online food delivery application.",
      businessDomain: "Marketplace",
      targetAudience: "Customers in one city",
      expectedOutcome: "Customers order food from local restaurants.",
    };

    const result = await runAnalysisForProject({
      supabase: guestA,
      projectId,
      input,
      client: mockClient,
    });
    expect(result.stages).toEqual([
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
    ]);

    const { data: project } = await guestA
      .from("projects")
      .select("status")
      .eq("id", projectId)
      .single();
    expect(project?.status).toBe("clarification_required");

    const { data: requirements } = await guestA
      .from("requirements")
      .select("code")
      .eq("project_id", projectId);
    expect((requirements ?? []).length).toBeGreaterThanOrEqual(2);

    const { data: questions } = await guestA
      .from("questions")
      .select("id")
      .eq("project_id", projectId);
    expect((questions ?? []).length).toBeGreaterThanOrEqual(1);

    const { data: gaps } = await guestA.from("project_gaps").select("id").eq("project_id", projectId);
    expect((gaps ?? []).length).toBeGreaterThanOrEqual(1);
  });

  it("blocks guests from admin RPCs and admin data, while preserving admin authentication", async () => {
    // Guest cannot promote itself or another user.
    const escalation = await guestA.rpc("admin_set_user_role", {
      p_user_id: guestBId,
      p_role: "admin",
    });
    expect(escalation.error).not.toBeNull();
    const { data: profileAfter } = await service
      .from("profiles")
      .select("role")
      .eq("id", guestBId)
      .single();
    expect(profileAfter?.role).toBe("client");

    // Guest cannot read admin-only tables.
    for (const table of ["email_notifications", "notifications"]) {
      const { data } = await guestA.from(table).select("id").limit(1);
      expect(data ?? []).toEqual([]);
    }

    // Real admin session still authenticates and can see guest projects.
    const projectId = await createDraftProject(guestA, guestAId, "Admin visible guest project");
    const { data: adminSees, error: adminError } = await adminUserClient
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .maybeSingle();
    expect(adminError).toBeNull();
    expect(adminSees?.id).toBe(projectId);

    const isAdmin = await adminUserClient.rpc("is_admin");
    expect(isAdmin.error).toBeNull();
    expect(isAdmin.data).toBe(true);

    const guestIsAdmin = await guestA.rpc("is_admin");
    expect(guestIsAdmin.data).toBe(false);

    // Admin can still manage roles; a guest cannot.
    const promote = await adminUserClient.rpc("admin_set_user_role", {
      p_user_id: guestBId,
      p_role: "developer",
    });
    expect(promote.error).toBeNull();
    const restore = await adminUserClient.rpc("admin_set_user_role", {
      p_user_id: guestBId,
      p_role: "client",
    });
    expect(restore.error).toBeNull();
  });

  it("runs owner analysis for an admin-owned project but keeps non-owner admin drafts locked", async () => {
    const input = {
      title: "Admin owned project",
      description: "An online ordering application for a local shop.",
      industry: "Retail",
      initialIdea: "I want a simple ordering site where local customers can place orders.",
    };
    const adminProjectId = await createDraftProject(
      adminUserClient,
      adminUserId,
      "Admin owned analysis",
    );
    const result = await runAnalysisForProject({
      supabase: adminUserClient,
      projectId: adminProjectId,
      input,
      client: createMockAiClient(pipelineHandlers()),
    });
    expect(result.stages).toHaveLength(4);
    const { data: adminProject } = await adminUserClient
      .from("projects")
      .select("status")
      .eq("id", adminProjectId)
      .single();
    expect(adminProject?.status).toBe("clarification_required");

    // A real admin still cannot start analysis on another user's draft.
    const guestProjectId = await createDraftProject(
      guestA,
      guestAId,
      "Admin must not analyze guest draft",
    );
    const { error: forbidden } = await adminUserClient
      .from("projects")
      .update({ status: "analyzing" })
      .eq("id", guestProjectId);
    expect(forbidden?.message).toMatch(/FORBIDDEN_STATUS_TRANSITION/);
    const { error: adminContent } = await adminUserClient
      .from("projects")
      .update({ title: "Admin must not rename guest draft" })
      .eq("id", guestProjectId);
    expect(adminContent?.message ?? "").toMatch(
      /DEVELOPER_CANNOT_EDIT_CLIENT_CONTENT|FORBIDDEN/,
    );
    const adminDelete = await adminUserClient
      .from("projects")
      .delete()
      .eq("id", guestProjectId)
      .select("id");
    expect(adminDelete.data ?? []).toEqual([]);

    // A non-owner developer also cannot update or delete the guest draft.
    const developerUpdate = await developerUserClient
      .from("projects")
      .update({ title: "Developer must not rename guest draft" })
      .eq("id", guestProjectId)
      .select("id");
    expect(developerUpdate.data ?? []).toEqual([]);
    const developerDelete = await developerUserClient
      .from("projects")
      .delete()
      .eq("id", guestProjectId)
      .select("id");
    expect(developerDelete.data ?? []).toEqual([]);

    const { data: unchanged } = await service
      .from("projects")
      .select("status, title")
      .eq("id", guestProjectId)
      .single();
    expect(unchanged).toMatchObject({ status: "draft", title: "Admin must not analyze guest draft" });
  });

  it("allows a developer owner and a developer editor to run the owner analysis lifecycle", async () => {
    const input = {
      title: "Developer lifecycle project",
      description: "An online ordering application for a local shop.",
      industry: "Retail",
      initialIdea: "I want a simple ordering site where local customers can place orders.",
    };
    const developerProjectId = await createDraftProject(
      developerUserClient,
      developerUserId,
      "Developer owned analysis",
    );
    await runAnalysisForProject({
      supabase: developerUserClient,
      projectId: developerProjectId,
      input,
      client: createMockAiClient(pipelineHandlers()),
    });
    const { data: developerProject } = await developerUserClient
      .from("projects")
      .select("status")
      .eq("id", developerProjectId)
      .single();
    expect(developerProject?.status).toBe("clarification_required");

    // A developer added as editor by the guest owner can also run the lifecycle.
    const editorProjectId = await createDraftProject(guestA, guestAId, "Editor member analysis");
    const memberInsert = await guestA.from("project_members").insert({
      project_id: editorProjectId,
      user_id: developerUserId,
      role: "editor",
    });
    expect(memberInsert.error).toBeNull();
    await runAnalysisForProject({
      supabase: developerUserClient,
      projectId: editorProjectId,
      input,
      client: createMockAiClient(pipelineHandlers()),
    });
    const { data: editorProject } = await service
      .from("projects")
      .select("status")
      .eq("id", editorProjectId)
      .single();
    expect(editorProject?.status).toBe("clarification_required");
  });

  it("retries a failed analysis safely without duplicate results", async () => {
    const input = {
      title: "Guest retry project",
      description: "An online food delivery application for local restaurants.",
      industry: "Food delivery",
      initialIdea: "I want a simple ordering site where local customers can place orders.",
    };
    const projectId = await createDraftProject(guestA, guestAId, "Guest retry project");
    const failingClient = createMockAiClient(
      pipelineHandlers({
        gap_risk: () => {
          throw new AiError("provider down", "provider", true);
        },
      }),
    );

    await expect(
      runAnalysisForProject({
        supabase: guestA,
        projectId,
        input,
        client: failingClient,
      }),
    ).rejects.toMatchObject({
      stage: "gap_risk",
      completedStages: ["requirement_analyzer", "requirement_classifier"],
    });

    const { data: afterFailure } = await guestA
      .from("projects")
      .select("status")
      .eq("id", projectId)
      .single();
    expect(afterFailure?.status).toBe("draft");
    const emptyRequirements = await guestA
      .from("requirements")
      .select("id")
      .eq("project_id", projectId);
    expect(emptyRequirements.data ?? []).toEqual([]);
    const { data: failureAudit } = await guestA
      .from("audit_events")
      .select("title, detail, metadata")
      .eq("project_id", projectId)
      .eq("event_type", "analysis_failed")
      .maybeSingle();
    expect(failureAudit?.title).toContain("Gap & Risk");
    expect(failureAudit?.detail).toContain("2 of 4 analysis stages completed");
    expect((failureAudit?.metadata as { stage?: string } | null)?.stage).toBe("gap_risk");

    // Retry with a healthy provider completes all four analysis agents.
    const result = await runAnalysisForProject({
      supabase: guestA,
      projectId,
      input,
      client: createMockAiClient(pipelineHandlers()),
    });
    expect(result.stages).toEqual([
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
    ]);
    const countRows = async () => {
      const [requirements, questions, gaps] = await Promise.all([
        guestA.from("requirements").select("id").eq("project_id", projectId),
        guestA.from("questions").select("id").eq("project_id", projectId),
        guestA.from("project_gaps").select("id").eq("project_id", projectId),
      ]);
      return {
        requirements: (requirements.data ?? []).length,
        questions: (questions.data ?? []).length,
        gaps: (gaps.data ?? []).length,
      };
    };
    const countsAfterRetry = await countRows();
    expect(countsAfterRetry.requirements).toBeGreaterThanOrEqual(1);

    // A further retry is rejected and does not duplicate any result.
    await expect(
      runAnalysisForProject({
        supabase: guestA,
        projectId,
        input,
        client: createMockAiClient(pipelineHandlers()),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await countRows()).toEqual(countsAfterRetry);
  });
});
