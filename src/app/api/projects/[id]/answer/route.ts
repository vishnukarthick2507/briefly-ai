import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireCustomer, dbError } from "@/lib/server/api";
import { createGeminiClient, AiError } from "@/lib/ai/ai-client";
import { answerValidationAgent } from "@/lib/ai/agents/answer-validator";
import { planAnswerEffects } from "@/lib/workflow/orchestrator";
import { recordAiExecution } from "@/lib/server/api";
import { AI_RATE_LIMITS, enforceRateLimit, getClientIp } from "@/lib/server/rate-limit";

// Extended schema for answer route.
import { z } from "zod";
const answerRouteSchema = z
  .object({
    questionId: z.string().uuid(),
    answerStatus: z.enum(["answered", "skipped", "undecided"]),
    answer: z.string().trim().max(4000).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.answerStatus === "answered" && (!value.answer || value.answer.length < 2)) {
      ctx.addIssue({
        code: "custom",
        path: ["answer"],
        message: "Write an answer before submitting.",
      });
    }
  });

export const maxDuration = 60;

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireCustomer();
  await enforceRateLimit(ctx.user.id, "answer", AI_RATE_LIMITS.answer, {
    ip: getClientIp(request),
  });

  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  const body = await parseJson(request, answerRouteSchema);

  // Load project.
  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) throw new Error("Project not found");

  const question = project.questions.find((q) => q.id === body.questionId);
  if (!question) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "NOT_FOUND", message: "Question not found." } },
      { status: 404 },
    );
  }

  const linkedRequirement = question.requirementId
    ? project.requirements.find((r) => r.id === question.requirementId) ?? null
    : null;

  const previousAnswers = project.questions
    .filter((q) => q.id !== question.id && q.answer)
    .map((q) => ({ question: q.question, answer: q.answer as string }));

  let validation: Awaited<ReturnType<typeof answerValidationAgent.run>>;
  if (body.answerStatus === "answered") {
    const client = createGeminiClient();
    const startedAt = Date.now();
    try {
      validation = await answerValidationAgent.run(client, {
        question: question.question,
        answerStatus: body.answerStatus,
        answer: body.answer ?? null,
        projectContext: [
          `Project title: ${project.title}`,
          `Short description: ${project.description}`,
          `Industry: ${project.industry}`,
          `Initial client idea:\n${project.initialIdea}`,
        ].join("\n"),
        linkedRequirement: linkedRequirement
          ? {
              code: linkedRequirement.code,
              title: linkedRequirement.title,
              description: linkedRequirement.description,
              status: linkedRequirement.status,
              approvalStatus: linkedRequirement.approvalStatus,
            }
          : null,
        relatedRequirements: project.requirements.map((r) => ({
          code: r.code,
          title: r.title,
          description: r.description,
          status: r.status,
          approvalStatus: r.approvalStatus,
        })),
        previousAnswers,
      });
    } catch (aiError) {
      const code = aiError instanceof AiError ? aiError.code : "error";
      await recordAiExecution(ctx.supabase, {
        projectId: id,
        stage: "answer_validator",
        model: client.model,
        status: code === "timeout" || code === "invalid_output" ? code : "error",
        latencyMs: Date.now() - startedAt,
        error: aiError instanceof Error ? aiError.message : "Answer validation failed",
      });
      throw aiError;
    }
    await recordAiExecution(ctx.supabase, {
      projectId: id,
      stage: "answer_validator",
      model: client.model,
      status: "success",
      latencyMs: Date.now() - startedAt,
    });
  } else {
    // Skipped or undecided answers change no scope. Do not spend an AI call.
    validation = {
      interpretation:
        body.answerStatus === "skipped"
          ? "The client skipped this question."
          : "The client marked this question as undecided.",
      validationStatus: "undecided",
      validationNotes:
        body.answerStatus === "skipped"
          ? "Skipped by the client. The item stays unresolved in the brief and risk report."
          : "Client is undecided. The item stays unresolved in the brief and risk report.",
      contradictions: [],
      requirementUpdates: [],
      newRequirements: [],
      followUpQuestion: null,
    };
  }

  const plan = planAnswerEffects({
    question,
    answerStatus: body.answerStatus,
    answer: body.answer ?? null,
    linkedRequirement,
    requirements: project.requirements,
    validation,
  });

  const questionStatus =
    body.answerStatus === "answered"
      ? plan.validationStatus === "accepted"
        ? "answered"
        : "open"
      : body.answerStatus === "skipped"
        ? "skipped"
        : "undecided";

  // One transaction applies the answer, requirement changes, revisions, the
  // follow-up question (including conflict follow-ups) and gap resolution.
  const { data: applied, error: applyError } = await ctx.supabase.rpc("apply_answer_effects", {
    p_project_id: id,
    p_question_id: question.id,
    p_answer: body.answerStatus === "answered" ? (body.answer ?? null) : null,
    p_answer_status: body.answerStatus,
    p_validation_status: plan.validationStatus,
    p_validation_notes: plan.validationNotes,
    p_question_status: questionStatus,
    p_updates: plan.updates.map((update) => ({
      requirementId: update.requirementId,
      before: update.before,
      after: update.after,
    })),
    p_new_requirements: plan.newRequirements,
    p_follow_up: plan.followUpQuestion,
    p_linked_requirement_id: linkedRequirement?.id ?? null,
    p_resolve_gaps: body.answerStatus === "answered" && Boolean(linkedRequirement),
  });
  if (applyError) dbError("apply_answer_effects", applyError);

  const updatedProject = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({
    success: true,
    data: { project: updatedProject, plan, applied: applied ?? null },
    error: null,
  });
});
