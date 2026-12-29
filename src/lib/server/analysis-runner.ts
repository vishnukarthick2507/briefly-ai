import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AiError,
  agentStageLabel,
  createGeminiClient,
  type StructuredAiClient,
} from "@/lib/ai/ai-client";
import { ApiError } from "@/lib/server/api";
import {
  runAnalysisPipeline,
  type AnalysisPipelineInput,
  type AnalysisPipelineResult,
} from "@/lib/workflow/orchestrator";
import { appendAudit, dbError, recordAiExecution } from "@/lib/server/api";

/**
 * Runs the four analysis agents and persists the result in one transaction.
 *
 * The project must be in draft (or already analyzing). On any failure the
 * project returns to draft so the client can retry safely. The database
 * function refuses to persist twice, so a retry cannot duplicate rows.
 */
export async function runAnalysisForProject(args: {
  supabase: SupabaseClient;
  projectId: string;
  input: AnalysisPipelineInput;
  client?: StructuredAiClient;
}): Promise<AnalysisPipelineResult> {
  const { supabase, projectId, input } = args;
  const client = args.client ?? createGeminiClient();

  const { data: claimedRows, error: analyzingError } = await supabase
    .from("projects")
    .update({ status: "analyzing" })
    .eq("id", projectId)
    .eq("status", "draft")
    .select("id");
  if (analyzingError) {
    dbError("projects.analyzing", analyzingError);
  }
  if (!claimedRows || claimedRows.length === 0) {
    const { data: current } = await supabase
      .from("projects")
      .select("status")
      .eq("id", projectId)
      .maybeSingle();
    if (current?.status === "analyzing") {
      throw new ApiError(409, "CONFLICT", "Analysis is already running for this project.");
    }
    throw new ApiError(409, "CONFLICT", "Only draft projects can be analyzed.");
  }

  const tracedClient: StructuredAiClient = {
    provider: client.provider,
    model: client.model,
    async generateJson(request, schema) {
      const startedAt = Date.now();
      try {
        const result = await client.generateJson(request, schema);
        await recordAiExecution(supabase, {
          projectId,
          stage: request.stage,
          model: result.model ?? client.model,
          status: "success",
          latencyMs: Date.now() - startedAt,
          promptTokens: result.usage?.promptTokens,
          outputTokens: result.usage?.outputTokens,
        });
        return result;
      } catch (error) {
        const code = error instanceof AiError ? error.code : "error";
        await recordAiExecution(supabase, {
          projectId,
          stage: request.stage,
          model: client.model,
          status:
            code === "timeout"
              ? "timeout"
              : code === "invalid_output"
                ? "invalid_output"
                : "error",
          latencyMs: Date.now() - startedAt,
          error: error instanceof Error ? error.message : "Analysis failed",
        });
        throw error;
      }
    },
  };

  try {
    const pipeline = await runAnalysisPipeline(tracedClient, input);
    const nextStatus =
      pipeline.questions.length > 0 ? "clarification_required" : "awaiting_client_review";

    const { error: persistError } = await supabase.rpc("apply_analysis_results", {
      p_project_id: projectId,
      p_requirements: pipeline.requirements.map((requirement) => ({
        tempId: requirement.tempId,
        code: requirement.requirementCode,
        title: requirement.title,
        description: requirement.description,
        category: requirement.category,
        status: requirement.status,
        evidence: requirement.evidence,
        sourceType: requirement.sourceType,
        approvalStatus: "pending",
        priority: requirement.priority,
        confidence: requirement.confidence ?? null,
      })),
      p_gaps: pipeline.gaps.map((gap) => ({
        kind: gap.kind,
        title: gap.title,
        description: gap.description,
        severity: gap.severity,
        impact: gap.impact,
        resolution: gap.resolution,
        requirement_temp_ids: gap.relatedTempIds,
      })),
      p_questions: pipeline.questions.map((question) => ({
        question: question.question,
        reason: question.reason,
        priority: question.priority,
        answerType: question.answerType,
        options: question.options,
        requirement_temp_ids: question.relatedTempIds,
      })),
      p_analysis_context: pipeline.analysisContext,
      p_next_status: nextStatus,
    });
    if (persistError) {
      dbError("apply_analysis_results", persistError);
    }
    return pipeline;
  } catch (error) {
    // Never leave a project stuck in 'analyzing'. A failed run is kept as a
    // draft with an audit record so the client can retry.
    const { error: rollbackError } = await supabase
      .from("projects")
      .update({ status: "draft" })
      .eq("id", projectId)
      .eq("status", "analyzing");
    if (rollbackError) {
      console.error(
        JSON.stringify({
          scope: "projects",
          error: "analysis_rollback_failed",
          message: rollbackError.message.slice(0, 200),
        }),
      );
    }
    const failedStage = error instanceof AiError ? error.stage : undefined;
    const completedStages = error instanceof AiError ? (error.completedStages ?? []) : [];
    await appendAudit(supabase, {
      projectId,
      eventType: "analysis_failed",
      title: failedStage
        ? `${agentStageLabel(failedStage)} agent failed`
        : "Analysis failed",
      detail: failedStage
        ? `The ${agentStageLabel(failedStage)} agent could not finish. ${completedStages.length} of 4 analysis stages completed. The project was kept as a draft.`
        : "The AI analysis could not be completed. The project was kept as a draft.",
      metadata: { stage: failedStage ?? null, completedStages },
    });
    throw error;
  }
}
