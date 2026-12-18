import { requireProjectAccess, loadProject, loadProfileNames, assertCanEdit } from "@/lib/server/project-repo";
import { NextResponse } from "next/server";
import { route, parseJson, requireUser } from "@/lib/server/api";
import { answerInputSchema } from "@/lib/workflow/schemas";
import { appendAudit } from "@/lib/server/api";
import { createGeminiClient } from "@/lib/ai/ai-client";
import { answerValidationAgent } from "@/lib/ai/agents/answer-validator";
import { planAnswerEffects } from "@/lib/workflow/orchestrator";

// Extended schema for answer route.
import { z } from "zod";
const answerRouteSchema = z.object({
  questionId: z.string().uuid(),
  answerStatus: z.enum(["answered", "skipped", "undecided"]),
  answer: z.string().trim().max(4000).nullable().optional(),
});

export const POST = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  const access = await requireProjectAccess(ctx.supabase, id, ctx.profile);
  assertCanEdit(access);

  const body = await parseJson(request, answerRouteSchema);

  // Load project.
  const names = await loadProfileNames(ctx.supabase, [access.row.user_id, access.row.assigned_developer_id]);
  const project = await loadProject(ctx.supabase, id, names);
  if (!project) throw new Error("Project not found");

  const question = project.questions.find((q) => q.id === body.questionId);
  if (!question) {
    return NextResponse.json({ success: false, data: null, error: { code: "NOT_FOUND", message: "Question not found." } }, { status: 404 });
  }

  const linkedRequirement = question.requirementId
    ? project.requirements.find((r) => r.id === question.requirementId) ?? null
    : null;

  const previousAnswers = project.questions
    .filter((q) => q.id !== question.id && q.answer)
    .map((q) => ({ question: q.question, answer: q.answer as string }));

  const client = createGeminiClient();
  const validation = await answerValidationAgent.run(client, {
    question: question.question,
    answerStatus: body.answerStatus,
    answer: body.answer ?? null,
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

  const plan = planAnswerEffects({
    question,
    answerStatus: body.answerStatus,
    answer: body.answer ?? null,
    linkedRequirement,
    requirements: project.requirements,
    validation,
  });

  const now = new Date().toISOString();

  // Insert answer record (append-only).
  await ctx.supabase.from("answers").insert({
    question_id: question.id,
    answer: body.answerStatus === "answered" ? (body.answer ?? null) : null,
    answer_status: body.answerStatus,
    validation_status: plan.validationStatus,
    validation_notes: plan.validationNotes,
    answered_by: ctx.user.id,
  });

  // Update question status.
  const questionStatus =
    body.answerStatus === "answered"
      ? plan.validationStatus === "accepted"
        ? "answered"
        : "open"
      : body.answerStatus === "skipped"
        ? "skipped"
        : "undecided";

  await ctx.supabase
    .from("questions")
    .update({
      status: questionStatus,
      answered_at: now,
    })
    .eq("id", question.id);

  // Apply requirement updates.
  if (plan.validationStatus !== "conflict") {
    for (const update of plan.updates) {
      await ctx.supabase
        .from("requirements")
        .update({
          status: update.after.status,
          description: update.after.description,
          evidence: update.after.evidence,
          source_type: update.after.sourceType,
          approval_status: update.after.approvalStatus,
        })
        .eq("id", update.requirementId);

      await ctx.supabase.from("requirement_revisions").insert({
        project_id: id,
        requirement_id: update.requirementId,
        changed_by: ctx.user.id,
        change_type: "updated_from_answer",
        before: update.before,
        after: update.after,
      });
    }

    // New requirements.
    for (const nr of plan.newRequirements) {
      const { data: insertedReq } = await ctx.supabase
        .from("requirements")
        .insert({
          project_id: id,
          code: `REQ-${String(project.requirements.length + 1).padStart(3, "0")}`,
          title: nr.title,
          description: nr.description,
          category: nr.category,
          status: nr.status,
          evidence: nr.evidence,
          source_type: nr.sourceType,
          approval_status: nr.approvalStatus,
          priority: nr.priority,
          confidence: nr.confidence,
        })
        .select("id")
        .single();
      if (insertedReq) {
        await ctx.supabase.from("requirement_revisions").insert({
          project_id: id,
          requirement_id: insertedReq.id,
          changed_by: ctx.user.id,
          change_type: "updated_from_answer",
          after: nr,
        });
      }
    }

    // Follow-up question.
    if (plan.followUpQuestion) {
      await ctx.supabase.from("questions").insert({
        project_id: id,
        requirement_id: linkedRequirement?.id ?? null,
        question: plan.followUpQuestion.question,
        reason: plan.followUpQuestion.reason,
        priority: plan.followUpQuestion.priority,
        answer_type: plan.followUpQuestion.answerType,
        options: plan.followUpQuestion.options ?? [],
        status: "open",
      });
    }

    // Resolve gaps linked to answered question's requirement.
    if (body.answerStatus === "answered" && linkedRequirement) {
      await ctx.supabase
        .from("project_gaps")
        .update({ status: "resolved" })
        .eq("project_id", id)
        .contains("requirement_ids", [linkedRequirement.id])
        .eq("status", "open");
    }
  }


  await appendAudit(ctx.supabase, {
    projectId: id,
    eventType: "answer_submitted",
    title: "Answer validated",
    detail: plan.validationStatus === "accepted" ? "Client answer accepted." : `Validation: ${plan.validationStatus}.`,
    metadata: { questionId: question.id, validationStatus: plan.validationStatus },
  });

  const updatedProject = await loadProject(ctx.supabase, id, names);
  return NextResponse.json({
    success: true,
    data: { project: updatedProject, plan },
    error: null,
  });
});