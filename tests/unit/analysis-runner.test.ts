import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError } from "@/lib/ai/ai-client";
import { runAnalysisForProject } from "@/lib/server/analysis-runner";
import type { AnalysisPipelineInput } from "@/lib/workflow/orchestrator";
import { createMockAiClient, pipelineHandlers } from "./fixtures";

const input: AnalysisPipelineInput = {
  title: "QuickBite",
  description: "An online food delivery application for local restaurants.",
  industry: "Food delivery",
  initialIdea: "I want to build an online food delivery application.",
};

interface RpcCall {
  name: string;
  params: Record<string, unknown>;
}

function createFakeSupabase(options: { failApply?: boolean } = {}) {
  const statusUpdates: string[] = [];
  const rpcCalls: RpcCall[] = [];

  const supabase = {
    from(table: string) {
      return {
        update(values: Record<string, unknown>) {
          if (table === "projects" && typeof values.status === "string") {
            statusUpdates.push(values.status);
          }
          const result = Promise.resolve({
            data: table === "projects" && values.status === "analyzing" ? [{ id: "project-1" }] : null,
            error: null,
          });
          return {
            eq() {
              return {
                eq() {
                  return {
                    select() {
                      return result;
                    },
                    then: result.then.bind(result),
                  };
                },
              };
            },
          };
        },
      };
    },
    rpc(name: string, params: Record<string, unknown>) {
      rpcCalls.push({ name, params });
      if (name === "apply_analysis_results" && options.failApply) {
        return Promise.resolve({ data: null, error: { message: "DB down" } });
      }
      return Promise.resolve({ data: null, error: null });
    },
  };

  return {
    supabase: supabase as unknown as SupabaseClient,
    statusUpdates,
    rpcCalls,
  };
}

describe("runAnalysisForProject", () => {
  it("persists the analysis in one RPC and records each stage", async () => {
    const fake = createFakeSupabase();
    const client = createMockAiClient(pipelineHandlers());

    const result = await runAnalysisForProject({
      supabase: fake.supabase,
      projectId: "project-1",
      input,
      client,
    });

    expect(result.requirements).toHaveLength(3);
    expect(fake.statusUpdates).toEqual(["analyzing"]);
    const stageRecords = fake.rpcCalls.filter((call) => call.name === "record_ai_execution");
    expect(stageRecords.map((call) => call.params.p_stage)).toEqual([
      "requirement_analyzer",
      "requirement_classifier",
      "gap_risk",
      "question_generator",
    ]);
    expect(stageRecords.every((call) => call.params.p_status === "success")).toBe(true);

    const apply = fake.rpcCalls.find((call) => call.name === "apply_analysis_results");
    expect(apply).toBeDefined();
    expect(apply?.params.p_project_id).toBe("project-1");
    expect(apply?.params.p_next_status).toBe("clarification_required");
    const requirements = apply?.params.p_requirements as Array<{ code: string }>;
    expect(requirements.map((item) => item.code)).toEqual(["REQ-001", "REQ-002", "REQ-003"]);
    expect(new Set(requirements.map((item) => item.code)).size).toBe(3);
    const questions = apply?.params.p_questions as Array<{ relatedTempIds?: unknown }>;
    expect(questions.length).toBe(3);
  });

  it("rolls the project back to draft and records the failure", async () => {
    const fake = createFakeSupabase();
    const client = createMockAiClient(
      pipelineHandlers({
        requirement_analyzer: () => {
          throw new AiError("provider timeout", "timeout", true);
        },
      }),
    );

    await expect(
      runAnalysisForProject({
        supabase: fake.supabase,
        projectId: "project-2",
        input,
        client,
      }),
    ).rejects.toMatchObject({ code: "timeout", stage: "requirement_analyzer" });

    expect(fake.statusUpdates).toEqual(["analyzing", "draft"]);
    expect(fake.rpcCalls.some((call) => call.name === "apply_analysis_results")).toBe(false);
    const record = fake.rpcCalls.find((call) => call.name === "record_ai_execution");
    expect(record?.params.p_stage).toBe("requirement_analyzer");
    expect(record?.params.p_status).toBe("timeout");
    const audit = fake.rpcCalls.find(
      (call) => call.name === "append_audit_event" && call.params.p_event_type === "analysis_failed",
    );
    expect(audit).toBeDefined();
    expect(audit?.params.p_title).toContain("Requirement Analyzer");
    expect(audit?.params.p_detail).toContain("Requirement Analyzer");
  });

  it("rolls back when the persistence function fails", async () => {
    const fake = createFakeSupabase({ failApply: true });
    const client = createMockAiClient(pipelineHandlers());

    await expect(
      runAnalysisForProject({
        supabase: fake.supabase,
        projectId: "project-3",
        input,
        client,
      }),
    ).rejects.toBeDefined();
    expect(fake.statusUpdates).toEqual(["analyzing", "draft"]);
  });
});
