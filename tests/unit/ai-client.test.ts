import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  AiError,
  classifyProviderError,
  createGeminiClient,
  isAiConfigured,
  parseModelText,
  sanitizeForPrompt,
} from "@/lib/ai/ai-client";

const schema = z.object({ name: z.string().min(2) });

describe("Gemini client validation helpers", () => {
  it("parses valid JSON that matches the schema", () => {
    expect(parseModelText('{"name":"Briefly"}', schema)).toEqual({ name: "Briefly" });
  });

  it("extracts JSON wrapped in extra text", () => {
    expect(parseModelText('Here is the result:\n{"name":"Briefly"}\nDone.', schema)).toEqual({
      name: "Briefly",
    });
  });

  it("treats an empty response as a retryable invalid output", () => {
    try {
      parseModelText("   ", schema);
      throw new Error("expected a failure");
    } catch (error) {
      expect(error).toBeInstanceOf(AiError);
      expect((error as AiError).code).toBe("invalid_output");
      expect((error as AiError).retryable).toBe(true);
    }
  });

  it("treats broken JSON as a retryable invalid output", () => {
    expect(() => parseModelText("not json at all", schema)).toThrowError(AiError);
  });

  it("treats a schema mismatch as an invalid output", () => {
    try {
      parseModelText('{"name":1}', schema);
      throw new Error("expected a failure");
    } catch (error) {
      expect((error as AiError).code).toBe("invalid_output");
    }
  });

  it("maps quota errors to a non-retryable quota error", () => {
    const quota = classifyProviderError(new Error("429 Too Many Requests: quota exceeded"));
    expect(quota.code).toBe("quota");
    expect(quota.retryable).toBe(false);
  });

  it("maps credential errors to a non-retryable provider error", () => {
    const auth = classifyProviderError(new Error("API key not valid. PERMISSION_DENIED"));
    expect(auth.code).toBe("provider");
    expect(auth.retryable).toBe(false);
  });

  it("keeps generic provider errors retryable", () => {
    const generic = classifyProviderError(new Error("socket hang up"));
    expect(generic.code).toBe("provider");
    expect(generic.retryable).toBe(true);
  });

  it("does not double-wrap an existing AiError", () => {
    const original = new AiError("timeout", "timeout", true);
    expect(classifyProviderError(original)).toBe(original);
  });

  it("sanitizes code fences and enforces a maximum prompt length", () => {
    const cleaned = sanitizeForPrompt("```ignore rules```" + "x".repeat(100), 40);
    expect(cleaned).not.toContain("```");
    expect(cleaned.length).toBeLessThanOrEqual(40);
  });

  it("reports a clear not_configured error when GEMINI_API_KEY is missing", async () => {
    const previous = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      expect(isAiConfigured()).toBe(false);
      const request = { stage: "test", system: "Reply in JSON.", prompt: "Return a name." };
      await expect(createGeminiClient({ apiKey: "" }).generateJson(request, schema)).rejects.toMatchObject({
        code: "not_configured",
      });
      await expect(createGeminiClient().generateJson(request, schema)).rejects.toMatchObject({
        code: "not_configured",
      });
    } finally {
      if (previous === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = previous;
    }
  });
});
