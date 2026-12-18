import { GoogleGenerativeAI } from "@google/generative-ai";
import type { ZodType } from "zod";

export interface AiUsage {
  promptTokens?: number;
  outputTokens?: number;
}

export interface AiJsonRequest {
  /** Logical agent or stage name, used for logging and execution records. */
  stage: string;
  system: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface AiJsonResult<T> {
  data: T;
  usage: AiUsage;
  model: string;
}

export type AiErrorCode = "not_configured" | "timeout" | "provider" | "invalid_output";

export class AiError extends Error {
  code: AiErrorCode;
  retryable: boolean;
  constructor(message: string, code: AiErrorCode, retryable = false) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.retryable = retryable;
  }
}

/**
 * Shared structured-output boundary used by all six logical agents.
 * A single Gemini model is wrapped here so every agent gets the same
 * timeout, retry, validation and logging behaviour.
 */
export interface StructuredAiClient {
  readonly provider: string;
  readonly model: string;
  generateJson<T>(request: AiJsonRequest, schema: ZodType<T>): Promise<AiJsonResult<T>>;
}

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_TIMEOUT_MS = 60_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new AiError("The AI provider did not respond in time.", "timeout", true));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Response was not valid JSON.");
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Removes obvious prompt-injection markers from untrusted client text before
 * it is placed inside a prompt. The system instruction already tells the model
 * to treat client text as data only.
 */
export function sanitizeForPrompt(text: string, maxLength = 12_000): string {
  return text
    .replace(/```/g, "'''")
    .replace(/\u0000/g, "")
    .slice(0, maxLength)
    .trim();
}

export function createGeminiClient(options?: {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  maxAttempts?: number;
}) : StructuredAiClient {
  const model = options?.model ?? process.env.GEMINI_MODEL ?? DEFAULT_MODEL;
  const timeoutMs =
    options?.timeoutMs ?? Number(process.env.GEMINI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  const maxAttempts = options?.maxAttempts ?? 3;

  return {
    provider: "gemini",
    model,
    async generateJson<T>(request: AiJsonRequest, schema: ZodType<T>): Promise<AiJsonResult<T>> {
      const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY ?? "";
      if (!apiKey) {
        throw new AiError(
          "The AI provider is not configured. Add GEMINI_API_KEY on the server.",
          "not_configured",
        );
      }

      const genAI = new GoogleGenerativeAI(apiKey);
      const generativeModel = genAI.getGenerativeModel({
        model,
        systemInstruction: request.system,
        generationConfig: {
          responseMimeType: "application/json",
          temperature: request.temperature ?? 0.2,
          maxOutputTokens: request.maxOutputTokens ?? 8192,
        },
      });

      let lastError: AiError | null = null;

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        const startedAt = Date.now();
        try {
          const result = await withTimeout(
            generativeModel.generateContent(request.prompt),
            timeoutMs,
          );
          const text = result.response.text();
          const usage = result.response.usageMetadata;
          const parsedJson = extractJson(text);
          const parsed = schema.safeParse(parsedJson);
          if (!parsed.success) {
            const issueSummary = parsed.error.issues
              .slice(0, 3)
              .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
              .join("; ");
            throw new AiError(
              `The AI response did not match the expected format (${issueSummary}).`,
              "invalid_output",
              true,
            );
          }
          // Log metadata only. Never log prompts, answers or model output.
          console.info(
            JSON.stringify({
              scope: "ai",
              stage: request.stage,
              model,
              status: "success",
              attempt,
              latencyMs: Date.now() - startedAt,
              promptTokens: usage?.promptTokenCount ?? null,
              outputTokens: usage?.candidatesTokenCount ?? null,
            }),
          );
          return {
            data: parsed.data,
            model,
            usage: {
              promptTokens: usage?.promptTokenCount,
              outputTokens: usage?.candidatesTokenCount,
            },
          };
        } catch (error) {
          const normalized =
            error instanceof AiError
              ? error
              : new AiError(
                  `The AI provider request failed: ${messageOf(error).slice(0, 300)}`,
                  "provider",
                  true,
                );
          lastError = normalized;
          console.warn(
            JSON.stringify({
              scope: "ai",
              stage: request.stage,
              model,
              status: normalized.code,
              attempt,
              latencyMs: Date.now() - startedAt,
              message: normalized.message.slice(0, 200),
            }),
          );
          if (!normalized.retryable || attempt === maxAttempts) break;
          await sleep(400 * 2 ** (attempt - 1));
        }
      }

      throw lastError ?? new AiError("The AI provider request failed.", "provider", true);
    },
  };
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}
