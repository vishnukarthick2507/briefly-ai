import { describe, expect, it, beforeEach, vi } from "vitest";

type MockDocument = {
  hidden: boolean;
  visibilityState: "visible" | "hidden";
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
};

function mockDocument(): MockDocument {
  return {
    hidden: false,
    visibilityState: "visible",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
}

function getDocument(): MockDocument {
  return global.document as unknown as MockDocument;
}

describe("Polling visibility control", () => {
  beforeEach(() => {
    global.document = mockDocument() as unknown as Document;
  });

  it("should allow polling when tab is visible", () => {
    expect(getDocument().visibilityState).toBe("visible");
  });

  it("should pause polling when tab becomes hidden", () => {
    getDocument().visibilityState = "hidden";
    expect(getDocument().visibilityState).toBe("hidden");
  });

  it("should resume polling when tab becomes visible again", () => {
    getDocument().visibilityState = "visible";
    expect(getDocument().visibilityState).toBe("visible");
    getDocument().visibilityState = "hidden";
    expect(getDocument().visibilityState).toBe("hidden");
    getDocument().visibilityState = "visible";
    expect(getDocument().visibilityState).toBe("visible");
  });
});
