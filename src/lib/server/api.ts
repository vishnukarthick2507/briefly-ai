import { AsyncLocalStorage } from "node:async_hooks";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { AiError, agentStageLabel } from "@/lib/ai/ai-client";
import { isDemoDeveloperEmail } from "@/lib/developer-teams";
import { maskContactDetails } from "@/lib/server/privacy";
import { createSupabaseServerClient, type SessionKind } from "@/lib/supabase/server";
import type { UserRole } from "@/types";

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "AI_PROVIDER_ERROR"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "CONFIGURATION_ERROR"
  | "INTERNAL_ERROR";

export class ApiError extends Error {
  status: number;
  code: ApiErrorCode;
  details?: unknown;

  constructor(status: number, code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ success: true, data, error: null }, { status });
}

export function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    { success: false, data: null, error: { code, message, ...(details ? { details } : {}) } },
    { status },
  );
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    const response = jsonError(error.status, error.code, error.message, error.details);
    const retryAfter =
      error.details && typeof error.details === "object"
        ? (error.details as { retryAfterSeconds?: unknown }).retryAfterSeconds
        : undefined;
    if (error.code === "RATE_LIMITED" && typeof retryAfter === "number") {
      response.headers.set("Retry-After", String(retryAfter));
    }
    return response;
  }
  if (error instanceof ZodError) {
    const first = error.issues[0];
    const details = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return jsonError(
      400,
      "VALIDATION_ERROR",
      first?.message ?? "Please check the submitted input.",
      details,
    );
  }
  if (error instanceof AiError) {
    const status =
      error.code === "timeout"
        ? 504
        : error.code === "not_configured"
          ? 503
          : error.code === "quota"
            ? 429
            : 502;
    const baseMessage =
      error.code === "not_configured"
        ? error.message
        : error.code === "timeout"
          ? "The AI provider took too long to respond. Please try again."
          : error.code === "quota"
            ? "The AI provider is busy or the quota is exhausted. Wait a moment and try again."
            : "The AI provider returned an unusable response. No changes were saved. Please try again.";
    const message = error.stage
      ? `${agentStageLabel(error.stage)} agent failed. ${baseMessage}`
      : baseMessage;
    const details = error.stage
      ? { stage: error.stage, completedStages: error.completedStages ?? [] }
      : undefined;
    console.error(
      JSON.stringify({
        scope: "api",
        error: "ai",
        code: error.code,
        stage: error.stage ?? null,
        completedStages: error.completedStages ?? [],
        message: error.message.slice(0, 300),
      }),
    );
    if (error.code === "quota") {
      return jsonError(429, "RATE_LIMITED", message, details);
    }
    return jsonError(status, "AI_PROVIDER_ERROR", message, details);
  }
  console.error(
    JSON.stringify({
      scope: "api",
      error: "unexpected",
      message: error instanceof Error ? error.message.slice(0, 400) : String(error).slice(0, 400),
    }),
  );
  return jsonError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}

/** Per-request flag set by requireAdmin when the caller is not a real administrator. */
const requestPrivacy = new AsyncLocalStorage<{ maskContacts: boolean }>();

/** True when this response must not contain email addresses or phone numbers. */
export function shouldMaskContacts(): boolean {
  return requestPrivacy.getStore()?.maskContacts ?? false;
}

async function withoutContactDetails(response: NextResponse): Promise<NextResponse> {
  if (!shouldMaskContacts() || !response.headers.get("content-type")?.includes("application/json")) {
    return response;
  }
  return NextResponse.json(maskContactDetails(await response.json()), {
    status: response.status,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Wraps a Route Handler so every error becomes the standard JSON envelope, and
 * so public admin responses leave the server without contact details.
 */
export function route<Args extends unknown[]>(
  handler: (...args: Args) => Promise<NextResponse>,
): (...args: Args) => Promise<NextResponse> {
  return (...args: Args) =>
    requestPrivacy.run({ maskContacts: false }, async () => {
      try {
        return await withoutContactDetails(await handler(...args));
      } catch (error) {
        return errorResponse(error);
      }
    });
}

export async function parseJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "The request body must be valid JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Please check the submitted input.",
      parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  return parsed.data;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
}

export interface AuthContext {
  supabase: SupabaseClient;
  user: User;
  profile: Profile;
  /** True for invisible guest sessions created for public customers. */
  isAnonymous: boolean;
}

export async function getSupabaseOrThrow(session: SessionKind = "visitor"): Promise<SupabaseClient> {
  try {
    return await createSupabaseServerClient(session);
  } catch {
    throw new ApiError(
      503,
      "CONFIGURATION_ERROR",
      "Supabase is not configured on this server. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
}

function isAnonymousUser(user: User): boolean {
  return (user as User & { is_anonymous?: boolean }).is_anonymous === true || !user.email;
}

async function loadAuthContext(supabase: SupabaseClient, user: User): Promise<AuthContext> {
  const isAnonymous = isAnonymousUser(user);
  const { data: profileRow } = await supabase
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("id", user.id)
    .maybeSingle();

  const fallbackName =
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
    (isAnonymous ? "Guest user" : (user.email ?? "User").split("@")[0]);

  const profile: Profile = profileRow
    ? {
        id: profileRow.id,
        full_name: profileRow.full_name || fallbackName,
        email: profileRow.email || user.email || "",
        role: profileRow.role as UserRole,
      }
    : {
        id: user.id,
        full_name: fallbackName,
        email: user.email ?? "",
        role: "client",
      };

  // Anyone can open a built-in team with one click, so treat those sessions as public.
  const store = requestPrivacy.getStore();
  if (store && isDemoDeveloperEmail(user.email)) store.maskContacts = true;

  return { supabase, user, profile, isAnonymous };
}

/** Derives the user and role from the verified server-side session. */
export async function requireUser(): Promise<AuthContext> {
  const supabase = await getSupabaseOrThrow();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  return loadAuthContext(supabase, data.user);
}

/** The developer team opened in this browser. It is separate from the visitor's own session. */
export async function requireTeam(): Promise<AuthContext> {
  const supabase = await getSupabaseOrThrow("team");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new ApiError(401, "UNAUTHENTICATED", "Choose a developer team to continue.");
  }
  return loadAuthContext(supabase, data.user);
}

/**
 * Picks the session for routes shared by the three portals: `?admin=1` comes
 * from the admin console, `?team=1` from a team page, and anything else is the
 * customer. The flag only selects a session. Every route still checks access.
 */
export async function requirePortalUser(request: Request): Promise<AuthContext> {
  const params = new URL(request.url).searchParams;
  if (params.get("admin") === "1") return requireUser();
  return params.get("team") === "1" ? requireTeam() : requireCustomer();
}

/**
 * Resolves the customer context without asking for an account. If the visitor
 * has no session yet, an invisible guest session is created. The guest user
 * has role "client" and every query still runs under Row Level Security, so
 * one guest can never see another guest's projects.
 */
export async function requireCustomer(): Promise<AuthContext> {
  const supabase = await getSupabaseOrThrow();
  const { data, error } = await supabase.auth.getUser();
  // Older visits stored a team session here. Give those visitors a guest workspace again.
  if (!error && data.user && !isDemoDeveloperEmail(data.user.email)) {
    return loadAuthContext(supabase, data.user);
  }

  const { data: guestData, error: guestError } = await supabase.auth.signInAnonymously({
    options: { data: { full_name: "Guest user" } },
  });
  if (guestError || !guestData.user) {
    console.error(
      JSON.stringify({
        scope: "auth",
        error: "anonymous_sign_in_failed",
        message: (guestError?.message ?? "no user returned").slice(0, 200),
      }),
    );
    throw new ApiError(
      503,
      "CONFIGURATION_ERROR",
      "Guest sessions are not enabled on this Supabase project. Enable anonymous sign-ins in Supabase Auth settings.",
    );
  }
  return loadAuthContext(supabase, guestData.user);
}

export function requireRole(ctx: AuthContext, roles: UserRole[]): void {
  if (!roles.includes(ctx.profile.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to do that.");
  }
}

export function requireDeveloper(ctx: AuthContext): void {
  if (ctx.isAnonymous) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to do that.");
  }
  requireRole(ctx, ["developer", "admin"]);
}

/**
 * Public admin access for the hackathon deployment.
 *
 * The dashboard itself stays unchanged. Admin API handlers switch to a
 * server-only Supabase service client after this explicit guard is called.
 * The service-role secret is never sent to the browser.
 *
 * WARNING: this intentionally makes admin APIs callable by anyone, because the
 * hackathon asks for a site without logins. Contact details are therefore
 * masked for everyone except a signed-in administrator, and account changes
 * use requireSignedInAdmin instead.
 */
export function requireAdmin(ctx: AuthContext): void {
  const store = requestPrivacy.getStore();
  if (store && ctx.profile.role !== "admin") store.maskContacts = true;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new ApiError(
      503,
      "CONFIGURATION_ERROR",
      "Public admin access is not configured. Set SUPABASE_SERVICE_ROLE_KEY on the server.",
    );
  }
  ctx.supabase = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** For changes that must never be public, such as granting roles. */
export function requireSignedInAdmin(ctx: AuthContext): void {
  if (ctx.isAnonymous || ctx.profile.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "Roles are locked in the public admin view. Sign in as an administrator to change them.");
  }
  requireAdmin(ctx);
}

/** Map a database failure to an ApiError without leaking database internals. */
export function dbError(context: string, error: { message?: string; code?: string } | null): never {
  const message = error?.message ?? "Database error";
  // Surface our own trigger/RLS error codes with safe messages.
  const known: Array<[RegExp, number, ApiErrorCode, string]> = [
    [/CLARIFICATION_REQUEST_NOT_OPEN|PROJECT_MISMATCH/i, 409, "CONFLICT", "This clarification request is not open for a response."],
    [/FORBIDDEN_STATUS_TRANSITION|INVALID_STATUS_TRANSITION/i, 409, "CONFLICT", "That status change is not allowed."],
    [/FORBIDDEN_ROLE_CHANGE|ONLY_PROJECT_OWNER|DEVELOPER_CANNOT_EDIT_CLIENT_CONTENT|FORBIDDEN_ASSIGNMENT_CHANGE|ADMIN_ASSIGNMENT_ONLY_ON_NON_HANDOVER|PROJECT_OWNER_IMMUTABLE/i, 403, "FORBIDDEN", "You do not have permission to do that."],
    [/row-level security|FORBIDDEN/i, 403, "FORBIDDEN", "You do not have permission to access this record."],
    [/QUESTION_NOT_FOUND|PROJECT_NOT_FOUND/i, 404, "NOT_FOUND", "That record was not found."],
    [/ANALYSIS_ALREADY_EXISTS/i, 409, "CONFLICT", "This project already has analysis results. Reload the project."],
    [/PROJECT_FROZEN|IMMUTABLE_SUBMITTED_BRIEF|SUBMISSIONS_IMMUTABLE|SUBMISSION_ALREADY_DECIDED|OPEN_CLARIFICATIONS/i, 409, "CONFLICT", "This project or submission is locked and cannot be changed in its current state."],
    [/PROJECT_NOT_REVIEWABLE|PROJECT_NOT_IN_CLARIFICATION|SUBMISSION_NOT_FOUND/i, 409, "CONFLICT", "This review action is not available in the current state."],
    [/CANNOT_CHANGE_OWN_ROLE|LAST_ADMIN|INVALID_ROLE/i, 403, "FORBIDDEN", "That role change is not allowed."],
    [/USER_NOT_FOUND/i, 404, "NOT_FOUND", "That user was not found."],
    [/ANALYSIS_NOT_RETRYABLE/i, 409, "CONFLICT", "Only draft projects can be analyzed."],
    [/PROJECT_NOT_SUBMITTABLE/i, 409, "CONFLICT", "This project cannot be submitted in its current state."],
    [/BRIEF_REQUIRED/i, 409, "CONFLICT", "Generate a brief before submitting."],
    [/duplicate key/i, 409, "CONFLICT", "That record already exists."],
  ];
  for (const [pattern, status, code, safeMessage] of known) {
    if (pattern.test(message)) {
      console.warn(JSON.stringify({ scope: "api", context, knownError: code, db: message.slice(0, 200) }));
      throw new ApiError(status, code, safeMessage);
    }
  }
  console.error(JSON.stringify({ scope: "api", context, error: message.slice(0, 300) }));
  throw new ApiError(500, "INTERNAL_ERROR", "The request could not be completed. Please try again.");
}

export async function appendAudit(
  supabase: SupabaseClient,
  input: {
    projectId: string | null;
    eventType: string;
    title: string;
    detail?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await supabase.rpc("append_audit_event", {
    p_project_id: input.projectId,
    p_event_type: input.eventType,
    p_title: input.title,
    p_detail: input.detail ?? "",
    p_metadata: input.metadata ?? {},
  });
  if (error) {
    // Service-role calls have NULL auth.uid(); fall back to a direct insert so
    // audit history is reliably preserved for admin/developer actions.
    const { error: insertError } = await supabase.from("audit_events").insert({
      project_id: input.projectId,
      event_type: input.eventType,
      title: input.title,
      detail: input.detail ?? "",
      metadata: input.metadata ?? {},
      actor_role: "admin",
    });
    if (insertError) {
      console.error(
        JSON.stringify({ scope: "audit", error: insertError.message.slice(0, 200), event: input.eventType }),
      );
    }
  }
}

export interface AiExecutionInput {
  projectId: string | null;
  stage: string;
  model: string;
  status: "success" | "error" | "timeout" | "invalid_output";
  latencyMs?: number;
  promptTokens?: number;
  outputTokens?: number;
  error?: string;
}

/** Persist one AI execution record for admins to inspect. Failures are logged, not thrown. */
export async function recordAiExecution(
  supabase: SupabaseClient,
  input: AiExecutionInput,
): Promise<void> {
  const { error } = await supabase.rpc("record_ai_execution", {
    p_project_id: input.projectId,
    p_stage: input.stage,
    p_provider: "gemini",
    p_model: input.model,
    p_status: input.status,
    p_latency_ms: input.latencyMs ?? null,
    p_prompt_tokens: input.promptTokens ?? null,
    p_output_tokens: input.outputTokens ?? null,
    p_error: input.error ? input.error.slice(0, 500) : null,
    p_metadata: {},
  });
  if (error) {
    console.error(
      JSON.stringify({ scope: "ai", error: "execution_record_failed", stage: input.stage, message: error.message.slice(0, 200) }),
    );
  }
}

export function uuidParam(value: string, label = "identifier"): string {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(value)) {
    throw new ApiError(400, "VALIDATION_ERROR", `Invalid ${label}.`);
  }
  return value;
}
