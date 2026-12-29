import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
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

let config: LocalSupabaseConfig;

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const userA = {
  email: `briefly-client-a-${suffix}@example.test`,
  password: "LocalTest123!",
  name: "Client Alpha",
};
const userB = {
  email: `briefly-client-b-${suffix}@example.test`,
  password: "LocalTest123!",
  name: "Client Beta",
};
const createdUserIds: string[] = [];

let admin: SupabaseClient;
let clientA: SupabaseClient;
let clientB: SupabaseClient;
let userIdA = "";
let userIdB = "";

async function createDraftProject(client: SupabaseClient, userId: string, title: string): Promise<string> {
  // No RETURNING here: the SELECT policy needs the owner membership created by
  // the AFTER INSERT trigger, so insert first and then load the row.
  const id = randomUUID();
  const { error } = await client.from("projects").insert({
    id,
    user_id: userId,
    title,
    description: "Integration test project for local Supabase workflow checks.",
    industry: "Food delivery",
    initial_idea: "I want to build an online food delivery application.",
    status: "draft",
  });
  if (error) throw new Error(`project insert failed: ${error.message}`);
  return id;
}

async function runAnalyze(
  client: SupabaseClient,
  projectId: string,
  options: { questions?: number } = {},
): Promise<{ requirementId: string; questionIds: string[]; gapId: string }> {
  const questionCount = options.questions ?? 2;
  const questions = Array.from({ length: questionCount }, (_, index) => ({
    question: `Which payment methods should customers use for option ${index + 1}?`,
    reason: "Payment method is not specified.",
    priority: index === 0 ? "high" : "medium",
    answerType: "single_choice",
    options: ["Card", "Cash"],
    requirement_temp_ids: ["R1"],
  }));
  const { error } = await client.rpc("apply_analysis_results", {
    p_project_id: projectId,
    p_requirements: [
      {
        tempId: "R1",
        code: "REQ-001",
        title: "Customers order food online",
        description: "Customers browse menus and place delivery orders online.",
        category: "functional",
        status: "confirmed",
        evidence: "I want to build an online food delivery application.",
        sourceType: "initial_input",
        approvalStatus: "pending",
        priority: "high",
        confidence: 0.9,
      },
    ],
    p_gaps: [
      {
        kind: "missing_information",
        title: "Payment method",
        description: "The idea does not state how customers pay.",
        severity: "high",
        impact: "Checkout cannot be built.",
        resolution: "Ask the client.",
        requirement_temp_ids: ["R1", "UNKNOWN"],
      },
    ],
    p_questions: questions,
    p_analysis_context: { businessObjective: "Sell food online." },
    p_next_status: "clarification_required",
  });
  if (error) throw new Error(`apply_analysis_results failed: ${error.message}`);

  const { data: requirements } = await client
    .from("requirements")
    .select("id")
    .eq("project_id", projectId)
    .limit(1);
  const { data: qRows } = await client
    .from("questions")
    .select("id")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  const { data: gaps } = await client
    .from("project_gaps")
    .select("id")
    .eq("project_id", projectId)
    .limit(1);
  return {
    requirementId: requirements?.[0]?.id as string,
    questionIds: (qRows ?? []).map((row) => row.id as string),
    gapId: gaps?.[0]?.id as string,
  };
}

async function countRows(
  client: SupabaseClient,
  table: string,
  projectId: string,
): Promise<number> {
  const { count, error } = await client
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);
  if (error) throw new Error(`${table} count failed: ${error.message}`);
  return count ?? 0;
}

describe("local Supabase workflow integration", () => {
  beforeAll(async () => {
    config = getLocalSupabaseConfig();
    assertLocalSupabaseUrl(config.url);
    admin = createServiceClient(config);
    await createTestUser(admin, userA);
    await createTestUser(admin, userB);
    const signedA = await signIn(config, userA.email, userA.password);
    clientA = signedA.client;
    userIdA = signedA.userId;
    const signedB = await signIn(config, userB.email, userB.password);
    clientB = signedB.client;
    userIdB = signedB.userId;
    createdUserIds.push(userIdA, userIdB);
  });

  afterAll(async () => {
    if (admin) await deleteTestUsers(admin, createdUserIds);
  });

  it("registers a new client through Supabase Auth and creates a client profile", async () => {
    const anon = createAnonClient(config);
    const email = `briefly-signup-${suffix}@example.test`;
    const { data, error } = await anon.auth.signUp({
      email,
      password: "LocalTest123!",
      options: { data: { full_name: "Signup Test" } },
    });
    expect(error).toBeNull();
    expect(data.user).toBeTruthy();
    if (data.user) createdUserIds.push(data.user.id);

    // Confirmations are disabled in the local hackathon environment, so
    // signup creates a usable session right away.
    expect(data.session).not.toBeNull();

    // The auth trigger creates the client profile from signup metadata.
    const { data: profile, error: profileError } = await anon
      .from("profiles")
      .select("full_name, role, email, phone, company")
      .eq("id", data.user!.id)
      .maybeSingle();
    expect(profileError).toBeNull();
    expect(profile?.full_name).toBe("Signup Test");
    expect(profile?.role).toBe("client");
    expect(profile?.email).toBe(email);

    // The same credentials can sign in again.
    const signedIn = await anon.auth.signInWithPassword({
      email,
      password: "LocalTest123!",
    });
    expect(signedIn.error).toBeNull();
    expect(signedIn.data.session).not.toBeNull();
    expect(signedIn.data.user?.id).toBe(data.user?.id);
  });

  it("persists analysis once, refuses duplicates and supports a safe draft retry", async () => {
    const projectId = await createDraftProject(clientA, userIdA, "Analysis integrity");
    const { error, data } = await clientA.rpc("apply_analysis_results", {
      p_project_id: projectId,
      p_requirements: [
        {
          tempId: "R1",
          code: "REQ-001",
          title: "Customers order food online",
          description: "Customers browse menus and place delivery orders online.",
          category: "functional",
          status: "confirmed",
          evidence: "I want to build an online food delivery application.",
          sourceType: "initial_input",
          approvalStatus: "pending",
          priority: "high",
          confidence: 0.9,
        },
      ],
      p_gaps: [
        {
          kind: "missing_information",
          title: "Payment method",
          description: "The idea does not state how customers pay.",
          severity: "high",
          impact: "Checkout cannot be built.",
          resolution: "Ask the client.",
          requirement_temp_ids: ["R1", "NOPE"],
        },
      ],
      p_questions: [
        {
          question: "Which payment methods should customers use?",
          reason: "Payment method is not specified.",
          priority: "high",
          answerType: "single_choice",
          options: ["Card", "Cash"],
          requirement_temp_ids: ["R1"],
        },
      ],
      p_analysis_context: { businessObjective: "Sell food online." },
      p_next_status: "clarification_required",
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ requirements: 1, gaps: 1, questions: 1 });

    const { data: project } = await clientA
      .from("projects")
      .select("status, analysis_context")
      .eq("id", projectId)
      .single();
    expect(project?.status).toBe("clarification_required");
    expect(project?.analysis_context).toMatchObject({ businessObjective: "Sell food online." });

    const { data: gap } = await clientA
      .from("project_gaps")
      .select("requirement_ids")
      .eq("project_id", projectId)
      .single();
    expect((gap?.requirement_ids as string[]).length).toBe(1);
    expect(await countRows(clientA, "audit_events", projectId)).toBeGreaterThan(0);

    // A second run must not add rows.
    const retry = await clientA.rpc("apply_analysis_results", {
      p_project_id: projectId,
      p_requirements: [],
      p_gaps: [],
      p_questions: [],
      p_analysis_context: {},
      p_next_status: "clarification_required",
    });
    expect(retry.error?.message).toMatch(/ANALYSIS_NOT_RETRYABLE/);
    expect(await countRows(clientA, "requirements", projectId)).toBe(1);
    expect(await countRows(clientA, "questions", projectId)).toBe(1);

    // A project with leftover rows cannot be analyzed again.
    const dirtyDraft = await createDraftProject(clientA, userIdA, "Dirty draft");
    const leftover = await clientA.from("requirements").insert({
      project_id: dirtyDraft,
      code: "REQ-001",
      title: "Leftover row",
      description: "An old partially persisted requirement.",
      category: "functional",
      status: "unclear",
      evidence: "Leftover",
      source_type: "initial_input",
      priority: "medium",
    });
    expect(leftover.error).toBeNull();
    const blocked = await clientA.rpc("apply_analysis_results", {
      p_project_id: dirtyDraft,
      p_requirements: [],
      p_gaps: [],
      p_questions: [],
      p_analysis_context: {},
      p_next_status: "clarification_required",
    });
    expect(blocked.error?.message).toMatch(/ANALYSIS_ALREADY_EXISTS/);
    expect(await countRows(clientA, "requirements", dirtyDraft)).toBe(1);

    // A clean draft can be retried and moved forward in one transaction.
    const cleanDraft = await createDraftProject(clientA, userIdA, "Clean retry draft");
    await runAnalyze(clientA, cleanDraft, { questions: 1 });
    const { data: retried } = await clientA
      .from("projects")
      .select("status")
      .eq("id", cleanDraft)
      .single();
    expect(retried?.status).toBe("clarification_required");
    expect(await countRows(clientA, "requirements", cleanDraft)).toBe(1);
  });

  it("answers an accepted question atomically with unique codes, revisions and gap resolution", async () => {
    const projectId = await createDraftProject(clientA, userIdA, "Accepted answer");
    const { requirementId, questionIds, gapId } = await runAnalyze(clientA, projectId);
    const questionId = questionIds[0]!;

    const { data, error } = await clientA.rpc("apply_answer_effects", {
      p_project_id: projectId,
      p_question_id: questionId,
      p_answer: "Customers can pay by card or cash on delivery.",
      p_answer_status: "answered",
      p_validation_status: "accepted",
      p_validation_notes: "Clear and consistent.",
      p_question_status: "answered",
      p_updates: [
        {
          requirementId,
          before: {
            status: "confirmed",
            description: "Customers browse menus and place delivery orders online.",
            evidence: "I want to build an online food delivery application.",
            approvalStatus: "pending",
          },
          after: {
            status: "confirmed",
            description: "Customers browse menus and pay by card or cash on delivery.",
            evidence: "Customers can pay by card or cash on delivery.",
            sourceType: "client_answer",
            approvalStatus: "pending",
          },
        },
      ],
      p_new_requirements: [
        {
          title: "Refund workflow",
          description: "Admins can refund card payments.",
          category: "functional",
          priority: "medium",
          evidence: "Admins should refund card payments.",
          sourceType: "client_answer",
          status: "confirmed",
          approvalStatus: "pending",
          confidence: "0.8",
        },
        {
          title: "Cash refund handling",
          description: "Restaurants can mark cash refunds as complete.",
          category: "functional",
          priority: "low",
          evidence: "Cash refunds need a manual step.",
          sourceType: "client_answer",
          status: "confirmed",
          approvalStatus: "pending",
          confidence: "0.8",
        },
      ],
      p_follow_up: {
        question: "Who handles refunds for cash orders?",
        reason: "Cash refund process is not clear.",
        priority: "medium",
        answerType: "text",
        options: [],
      },
      p_linked_requirement_id: requirementId,
      p_resolve_gaps: true,
    });
    expect(error).toBeNull();
    expect((data as { newRequirementCodes: string[] }).newRequirementCodes).toEqual([
      "REQ-002",
      "REQ-003",
    ]);

    const { data: requirements } = await clientA
      .from("requirements")
      .select("code, description")
      .eq("project_id", projectId)
      .order("code");
    expect(requirements?.map((row) => row.code)).toEqual(["REQ-001", "REQ-002", "REQ-003"]);
    expect(requirements?.[0]?.description).toContain("pay by card or cash");

    const { data: answer } = await clientA
      .from("answers")
      .select("validation_status, answer")
      .eq("question_id", questionId)
      .single();
    expect(answer?.validation_status).toBe("accepted");
    expect(answer?.answer).toBe("Customers can pay by card or cash on delivery.");

    expect(await countRows(clientA, "requirement_revisions", projectId)).toBe(3);

    const { data: followUps } = await clientA
      .from("questions")
      .select("question, status, requirement_id")
      .eq("project_id", projectId)
      .eq("question", "Who handles refunds for cash orders?");
    expect(followUps).toHaveLength(1);
    expect(followUps?.[0]?.status).toBe("open");
    expect(followUps?.[0]?.requirement_id).toBe(requirementId);

    const { data: gap } = await clientA
      .from("project_gaps")
      .select("status")
      .eq("id", gapId)
      .single();
    expect(gap?.status).toBe("resolved");

    const { data: project } = await clientA
      .from("projects")
      .select("status")
      .eq("id", projectId)
      .single();
    expect(project?.status).toBe("clarification_required");
  });

  it("keeps conflict follow-up questions without applying any requirement change", async () => {
    const projectId = await createDraftProject(clientA, userIdA, "Conflict follow-up");
    const { requirementId, questionIds, gapId } = await runAnalyze(clientA, projectId);
    const [questionOne, questionTwo] = questionIds;

    const { data: before } = await clientA
      .from("requirements")
      .select("description, status, approval_status")
      .eq("id", requirementId)
      .single();

    const conflictPayload = {
      p_project_id: projectId,
      p_answer: "Card only. Remove cash payments and tracking.",
      p_answer_status: "answered",
      p_validation_status: "conflict",
      p_validation_notes: "Conflicts with earlier decision.",
      p_question_status: "open",
      p_updates: [
        {
          requirementId,
          before: { status: "confirmed", description: before?.description, evidence: "x", approvalStatus: "pending" },
          after: {
            status: "confirmed",
            description: "This change must be blocked.",
            evidence: "Blocked answer",
            sourceType: "client_answer",
            approvalStatus: "pending",
          },
        },
      ],
      p_new_requirements: [
        {
          title: "Blocked new requirement",
          description: "Must not be inserted for a conflict answer.",
          category: "functional",
          priority: "low",
          evidence: "Blocked",
          sourceType: "client_answer",
          status: "confirmed",
          approvalStatus: "pending",
          confidence: "0.5",
        },
      ],
      p_follow_up: {
        question: "Which payment decision should apply?",
        reason: "The answer changes an earlier decision.",
        priority: "high",
        answerType: "text",
        options: [],
      },
      p_linked_requirement_id: requirementId,
      p_resolve_gaps: true,
    };

    const first = await clientA.rpc("apply_answer_effects", {
      ...conflictPayload,
      p_question_id: questionOne,
    });
    expect(first.error).toBeNull();
    expect((first.data as { followUpQuestionId: string | null }).followUpQuestionId).toBeTruthy();
    expect((first.data as { newRequirementCodes: string[] }).newRequirementCodes).toEqual([]);

    const { data: after } = await clientA
      .from("requirements")
      .select("description, status, approval_status")
      .eq("id", requirementId)
      .single();
    expect(after).toEqual(before);
    expect(await countRows(clientA, "requirements", projectId)).toBe(1);

    const { data: question } = await clientA
      .from("questions")
      .select("status")
      .eq("id", questionOne)
      .single();
    expect(question?.status).toBe("open");

    const { data: conflictAnswer } = await clientA
      .from("answers")
      .select("validation_status, answer")
      .eq("question_id", questionOne)
      .single();
    expect(conflictAnswer?.validation_status).toBe("conflict");
    expect(conflictAnswer?.answer).toContain("Card only");

    const { data: followUpRows } = await clientA
      .from("questions")
      .select("id")
      .eq("project_id", projectId)
      .eq("question", "Which payment decision should apply?");
    expect(followUpRows).toHaveLength(1);

    const { data: gap } = await clientA
      .from("project_gaps")
      .select("status")
      .eq("id", gapId)
      .single();
    expect(gap?.status).toBe("open");

    // Same follow-up text on a second conflict must not create a duplicate.
    const second = await clientA.rpc("apply_answer_effects", {
      ...conflictPayload,
      p_question_id: questionTwo,
      p_follow_up: {
        ...conflictPayload.p_follow_up,
        question: "  which payment decision should apply? ",
      },
    });
    expect(second.error).toBeNull();
    expect((second.data as { followUpQuestionId: string | null }).followUpQuestionId).toBeNull();
    const { data: allFollowUps } = await clientA
      .from("questions")
      .select("id")
      .eq("project_id", projectId)
      .ilike("question", "which payment decision should apply?");
    expect(allFollowUps).toHaveLength(1);
  });

  it("isolates projects between clients through RLS and RPC checks", async () => {
    const projectId = await createDraftProject(clientA, userIdA, "Private project");
    const { questionIds, requirementId } = await runAnalyze(clientA, projectId);

    const { data: ownProject } = await clientA
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .maybeSingle();
    expect(ownProject?.id).toBe(projectId);

    const { data: foreignProject } = await clientB
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .maybeSingle();
    expect(foreignProject).toBeNull();

    const { data: foreignRequirements } = await clientB
      .from("requirements")
      .select("id")
      .eq("project_id", projectId);
    expect(foreignRequirements).toEqual([]);

    const foreignInsert = await clientB.from("requirements").insert({
      project_id: projectId,
      code: "REQ-999",
      title: "Injected requirement",
      description: "A client must not write into another client's project.",
      category: "functional",
      status: "unclear",
      evidence: "none",
      source_type: "analyst",
      priority: "low",
    });
    expect(foreignInsert.error).not.toBeNull();

    const foreignAnswer = await clientB.rpc("apply_answer_effects", {
      p_project_id: projectId,
      p_question_id: questionIds[0],
      p_answer: "Injected answer",
      p_answer_status: "answered",
      p_validation_status: "accepted",
      p_validation_notes: "Injected",
      p_question_status: "answered",
      p_updates: [],
      p_new_requirements: [],
      p_follow_up: null,
      p_linked_requirement_id: requirementId,
      p_resolve_gaps: false,
    });
    expect(foreignAnswer.error).not.toBeNull();

    const foreignSubmit = await clientB.rpc("submit_project_for_review", {
      p_project_id: projectId,
      p_checklist: {},
    });
    expect(foreignSubmit.error).not.toBeNull();

    const answersCheck = await clientA
      .from("answers")
      .select("id", { count: "exact", head: true })
      .in("question_id", questionIds);
    expect(answersCheck.error).toBeNull();
    expect(answersCheck.count ?? 0).toBe(0);
    expect(await countRows(clientA, "requirements", projectId)).toBe(1);
  });

  it("rejects direct project_submissions INSERT and allows only RPC submission", async () => {
    const projectId = await createDraftProject(clientA, userIdA, "Direct insert guard");
    await runAnalyze(clientA, projectId);

    const briefInsert = await clientA
      .from("briefs")
      .insert({
        project_id: projectId,
        version: 1,
        content: { executiveSummary: "Guard test brief." },
        audit_status: "needs_review",
        audit_report: {},
        created_by: userIdA,
      })
      .select("id")
      .single();
    expect(briefInsert.error).toBeNull();
    const briefId = briefInsert.data!.id as string;

    // Direct INSERT into project_submissions must be rejected by RLS.
    const directInsert = await clientA.from("project_submissions").insert({
      project_id: projectId,
      submitted_by: userIdA,
      brief_id: briefId,
      brief_version: 1,
      submission_version: 999,
      checklist: {},
      approval_snapshot: {},
      snapshot: {},
    });
    expect(directInsert.error).not.toBeNull();

    // No submission record should exist from the rejected insert.
    const { data: submissionsBefore } = await clientA
      .from("project_submissions")
      .select("id")
      .eq("project_id", projectId);
    expect(submissionsBefore).toHaveLength(0);

    // RPC submission still works.
    const submitted = await clientA.rpc("submit_project_for_review", {
      p_project_id: projectId,
      p_checklist: { briefReviewed: true },
    });
    expect(submitted.error).toBeNull();
    expect(submitted.data).toMatchObject({ status: "submitted_for_review" });

    // Now exactly one submission exists, created by the RPC.
    const { data: submissionsAfter } = await clientA
      .from("project_submissions")
      .select("id, submission_version")
      .eq("project_id", projectId);
    expect(submissionsAfter).toHaveLength(1);
    expect(submissionsAfter?.[0]?.submission_version).not.toBe(999);
  });

  it("submits a brief atomically, creates the submission record and rejects a second submit", async () => {
    const projectId = await createDraftProject(clientA, userIdA, "Submission flow");
    await runAnalyze(clientA, projectId);

    const missingBrief = await clientA.rpc("submit_project_for_review", {
      p_project_id: projectId,
      p_checklist: {
        briefReviewed: true,
        unresolvedUnderstood: true,
        scopeConfirmed: true,
      },
    });
    expect(missingBrief.error?.message).toMatch(/BRIEF_REQUIRED/);

    const briefInsert = await clientA
      .from("briefs")
      .insert({
        project_id: projectId,
        version: 1,
        content: { executiveSummary: "Integration test brief." },
        audit_status: "needs_review",
        audit_report: {},
        created_by: userIdA,
      })
      .select("id")
      .single();
    expect(briefInsert.error).toBeNull();
    const briefId = briefInsert.data!.id as string;

    const checklist = {
      briefReviewed: true,
      unresolvedUnderstood: true,
      scopeConfirmed: true,
    };
    const submitted = await clientA.rpc("submit_project_for_review", {
      p_project_id: projectId,
      p_checklist: checklist,
    });
    expect(submitted.error).toBeNull();
    expect(submitted.data).toMatchObject({
      briefId,
      briefVersion: 1,
      status: "submitted_for_review",
    });

    const { data: project } = await clientA
      .from("projects")
      .select("status, submitted_at, submitted_brief_id, submitted_brief_version")
      .eq("id", projectId)
      .single();
    expect(project?.status).toBe("submitted_for_review");
    expect(project?.submitted_at).toBeTruthy();
    expect(project?.submitted_brief_id).toBe(briefId);
    expect(project?.submitted_brief_version).toBe(1);

    const { data: submissions } = await clientA
      .from("project_submissions")
      .select("brief_id, checklist, submitted_by")
      .eq("project_id", projectId);
    expect(submissions).toHaveLength(1);
    expect(submissions?.[0]?.brief_id).toBe(briefId);
    expect(submissions?.[0]?.checklist).toMatchObject(checklist);
    expect(submissions?.[0]?.submitted_by).toBe(userIdA);

    const audit = await clientA
      .from("audit_events")
      .select("id")
      .eq("project_id", projectId)
      .eq("event_type", "brief_submitted");
    expect(audit.data?.length).toBe(1);

    const secondSubmit = await clientA.rpc("submit_project_for_review", {
      p_project_id: projectId,
      p_checklist: checklist,
    });
    expect(secondSubmit.error?.message).toMatch(/PROJECT_NOT_SUBMITTABLE/);
    const { data: submissionsAfter } = await clientA
      .from("project_submissions")
      .select("id")
      .eq("project_id", projectId);
    expect(submissionsAfter).toHaveLength(1);
  });
});
