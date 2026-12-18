import { z } from "zod";
import {
  answerInputSchema,
  prioritySchema,
  requirementCategorySchema,
  requirementStatusSchema,
  sourceTypeSchema,
} from "@/lib/workflow/schemas";

/**
 * Structured outputs for the six logical agents. Every model response is
 * parsed with these schemas before anything is stored or returned.
 */

const shortText = z.string().trim().min(2).max(300);
const mediumText = z.string().trim().min(2).max(1500);

// 1. Requirement Analyzer -----------------------------------------------------
export const analyzerItemSchema = z.object({
  tempId: z.string().trim().min(1).max(40),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(1200),
  category: requirementCategorySchema,
  priority: prioritySchema,
  evidence: z.string().trim().min(2).max(600),
  sourceType: sourceTypeSchema,
  confidence: z.number().min(0).max(1),
});
export const analyzerOutputSchema = z.object({
  requirements: z.array(analyzerItemSchema).min(1).max(40),
  userRoles: z.array(shortText).max(15).default([]),
  integrations: z.array(shortText).max(15).default([]),
  constraints: z.array(mediumText).max(20).default([]),
  dataRequirements: z.array(mediumText).max(20).default([]),
  userWorkflows: z.array(mediumText).max(20).default([]),
  explicitExclusions: z.array(mediumText).max(15).default([]),
  unknowns: z.array(mediumText).max(20).default([]),
  targetUsers: z.array(mediumText).max(10).default([]),
  businessObjective: z.string().trim().max(1200).default(""),
  problemStatement: z.string().trim().max(1500).default(""),
});
export type AnalyzerOutput = z.infer<typeof analyzerOutputSchema>;

// 2. Requirement Classifier ---------------------------------------------------
export const classifierOutputSchema = z.object({
  classifications: z
    .array(
      z.object({
        tempId: z.string().trim().min(1).max(40),
        classification: requirementStatusSchema,
        confidence: z.number().min(0).max(1),
        rationale: z.string().trim().min(2).max(600),
      }),
    )
    .min(1)
    .max(40),
});
export type ClassifierOutput = z.infer<typeof classifierOutputSchema>;

// 3. Gap & Risk Agent ---------------------------------------------------------
export const gapRiskOutputSchema = z.object({
  gaps: z
    .array(
      z.object({
        kind: z.enum(["missing_information", "ambiguity", "contradiction", "dependency", "risk"]),
        title: z.string().trim().min(3).max(160),
        description: z.string().trim().min(5).max(1000),
        severity: z.enum(["critical", "high", "medium", "low"]),
        impact: z.string().trim().min(2).max(800),
        resolution: z.string().trim().min(2).max(800),
        relatedTempIds: z.array(z.string()).max(10).default([]),
      }),
    )
    .max(30)
    .default([]),
});
export type GapRiskOutput = z.infer<typeof gapRiskOutputSchema>;

// 4. Clarification Question Generator ----------------------------------------
export const questionOutputSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().trim().min(8).max(400),
        reason: z.string().trim().min(5).max(600),
        priority: prioritySchema,
        answerType: z.enum(["text", "single_choice", "multi_choice", "boolean"]),
        options: z.array(z.string().trim().min(1).max(120)).max(8).default([]),
        relatedTempIds: z.array(z.string()).max(6).default([]),
      }),
    )
    .max(25)
    .default([]),
});
export type QuestionOutput = z.infer<typeof questionOutputSchema>;

// 5. Answer Validation Agent --------------------------------------------------
export const answerValidationOutputSchema = z.object({
  interpretation: z.string().trim().min(2).max(1200),
  validationStatus: z.enum(["accepted", "needs_clarification", "conflict", "undecided"]),
  validationNotes: z.string().trim().min(2).max(1200),
  contradictions: z
    .array(
      z.object({
        description: z.string().trim().min(3).max(600),
        requirementCode: z.string().trim().max(20).nullable().default(null),
      }),
    )
    .max(10)
    .default([]),
  requirementUpdates: z
    .array(
      z.object({
        requirementCode: z.string().trim().min(1).max(20),
        proposedStatus: requirementStatusSchema,
        proposedDescription: z.string().trim().min(5).max(1200).nullable().default(null),
        evidence: z.string().trim().min(2).max(600),
        rationale: z.string().trim().min(2).max(600),
      }),
    )
    .max(10)
    .default([]),
  newRequirements: z
    .array(
      z.object({
        title: z.string().trim().min(3).max(160),
        description: z.string().trim().min(5).max(1200),
        category: requirementCategorySchema,
        priority: prioritySchema,
        evidence: z.string().trim().min(2).max(600),
      }),
    )
    .max(8)
    .default([]),
  followUpQuestion: z
    .object({
      question: z.string().trim().min(8).max(400),
      reason: z.string().trim().min(5).max(600),
      priority: prioritySchema,
      answerType: z.enum(["text", "single_choice", "multi_choice", "boolean"]),
      options: z.array(z.string().trim().min(1).max(120)).max(8).default([]),
    })
    .nullable()
    .default(null),
});
export type AnswerValidationOutput = z.infer<typeof answerValidationOutputSchema>;

// 6. Brief Generation & Audit Agent ------------------------------------------
export const briefGenerationOutputSchema = z.object({
  brief: z.object({
    projectOverview: z.string().trim().min(20).max(2000),
    businessProblem: z.string().trim().min(10).max(2000),
    objectives: z.array(mediumText).max(12).default([]),
    targetUsers: z.array(mediumText).max(12).default([]),
    userRoles: z.array(mediumText).max(15).default([]),
    userWorkflows: z.array(mediumText).max(20).default([]),
    technicalRequirements: z.array(mediumText).max(25).default([]),
    integrationRequirements: z.array(mediumText).max(15).default([]),
    dataRequirements: z.array(mediumText).max(20).default([]),
    constraints: z.array(mediumText).max(20).default([]),
    dependencies: z.array(mediumText).max(20).default([]),
    scope: z.array(mediumText).max(40).default([]),
    outOfScope: z.array(mediumText).max(25).default([]),
    risks: z
      .array(
        z.object({
          title: z.string().trim().min(3).max(160),
          description: z.string().trim().min(5).max(1000),
          severity: z.enum(["critical", "high", "medium", "low"]),
        }),
      )
      .max(30)
      .default([]),
    acceptanceCriteria: z.array(mediumText).max(25).default([]),
    openQuestions: z.array(mediumText).max(30).default([]),
  }),
  audit: z.object({
    missingSections: z.array(z.string().trim().min(2).max(120)).max(20).default([]),
    unsupportedClaims: z.array(z.string().trim().min(2).max(300)).max(30).default([]),
    recommendations: z.array(z.string().trim().min(2).max(500)).max(15).default([]),
    summary: z.string().trim().max(1200).default(""),
  }),
});
export type BriefGenerationOutput = z.infer<typeof briefGenerationOutputSchema>;

export const answerInputForAgentSchema = answerInputSchema;
