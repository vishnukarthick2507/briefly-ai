import { z } from "zod";

const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be at most ${max} characters.`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

export const uuidSchema = z.string().uuid("Invalid identifier.");

export const prioritySchema = z.enum(["high", "medium", "low"]);
export const requirementCategorySchema = z.enum([
  "functional",
  "non_functional",
  "business",
  "constraint",
  "integration",
  "security",
  "performance",
  "usability",
  "other",
]);
export const requirementStatusSchema = z.enum(["confirmed", "missing", "unclear", "assumption"]);
export const approvalStatusSchema = z.enum(["pending", "approved", "rejected", "not_required"]);
export const sourceTypeSchema = z.enum([
  "initial_input",
  "client_answer",
  "ai_inference",
  "analyst",
]);

export const createProjectSchema = z.object({
  title: trimmed(3, 160, "Project name"),
  description: trimmed(10, 600, "Description"),
  industry: trimmed(2, 80, "Industry"),
  initialIdea: trimmed(30, 8000, "Initial idea"),
  businessDomain: optionalText(200),
  targetAudience: optionalText(500),
  expectedOutcome: optionalText(1000),
  budget: optionalText(120),
  timeline: optionalText(120),
  constraints: optionalText(1500),
});
export type CreateProjectPayload = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  title: trimmed(3, 160, "Project name").optional(),
  description: trimmed(10, 600, "Description").optional(),
  businessDomain: optionalText(200),
  targetAudience: optionalText(500),
  expectedOutcome: optionalText(1000),
  budget: optionalText(120),
  timeline: optionalText(120),
  constraints: optionalText(1500),
});

export const analyzeSchema = z.object({
  forceRefresh: z.boolean().optional().default(false),
});

export const requirementEditSchema = z.object({
  title: trimmed(4, 160, "Requirement title"),
  description: trimmed(8, 2000, "Requirement description"),
  category: requirementCategorySchema,
  priority: prioritySchema,
});

export const reviewDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected", "pending"]),
});

export const answerInputSchema = z
  .object({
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

export const generateBriefSchema = z.object({
  includeUnresolvedItems: z.boolean().optional().default(true),
});

export const submitProjectSchema = z.object({
  briefReviewed: z.literal(true, {
    message: "Confirm that you reviewed the latest brief.",
  }),
  unresolvedUnderstood: z.literal(true, {
    message: "Confirm that you understand any unresolved items.",
  }),
  scopeConfirmed: z.literal(true, {
    message: "Confirm that the scope and exclusions are correct.",
  }),
});

export const respondClarificationSchema = z.object({
  message: trimmed(5, 4000, "Response"),
});

export const developerClarificationSchema = z.object({
  subject: trimmed(3, 160, "Subject"),
  message: trimmed(10, 4000, "Message"),
});

export const developerNoteSchema = z.object({
  body: trimmed(2, 4000, "Note"),
});

export const handoverDecisionSchema = z
  .object({
    decision: z.enum(["accepted", "rejected"]),
    reason: z.string().trim().max(2000).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "rejected" && (!value.reason || value.reason.length < 5)) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Give a reason when you reject a handover.",
      });
    }
  });

export const assignmentSchema = z.object({
  developerId: uuidSchema.nullable(),
});

export const developerStatusSchema = z.object({
  status: z.enum(["in_development", "completed", "archived"]),
});

export const memberInviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  role: z.enum(["editor", "viewer"]),
});

export const profileUpdateSchema = z.object({
  fullName: trimmed(2, 120, "Name"),
});

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(200),
});

export const signupSchema = z.object({
  name: trimmed(2, 120, "Full name"),
  email: emailSchema,
  phone: z.string().trim().min(7, "Enter your mobile number.").max(30, "Phone must be at most 30 characters."),
  company: z.string().trim().max(200, "Company must be at most 200 characters.").optional(),
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(200)
    .regex(/[A-Za-z]/, "Include at least one letter.")
    .regex(/\d/, "Include at least one number."),
});

export const passwordUpdateSchema = z.object({
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(200)
    .regex(/[A-Za-z]/, "Include at least one letter.")
    .regex(/\d/, "Include at least one number."),
});

export const roleUpdateSchema = z.object({
  role: z.enum(["client", "developer", "admin"]),
});

export const idParamSchema = uuidSchema;

export type AnswerInputPayload = z.infer<typeof answerInputSchema>;
export type RequirementEditPayload = z.infer<typeof requirementEditSchema>;
export type SubmitProjectPayload = z.infer<typeof submitProjectSchema>;
