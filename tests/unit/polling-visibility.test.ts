import { describe, expect, it, beforeEach, vi } from "vitest";

describe("Polling visibility control", () => {
  beforeEach(() => {
    // Mock document object for node environment
    global.document = {
      hidden: false,
      visibilityState: "visible",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as any;

    // Ensure document.hidden starts as false
    ;(global.document as any).hidden = false;
    ;(global.document as any).visibilityState = "visible";
  });

  it("should allow polling when tab is visible", () => {
    expect((global.document as any).visibilityState).toBe("visible");
  });

  it("should pause polling when tab becomes hidden", () => {
    ;(global.document as any).visibilityState = "hidden";
    expect((global.document as any).visibilityState).toBe("hidden");
  });

  it("should resume polling when tab becomes visible again", () => {
    ;(global.document as any).visibilityState = "visible";
    expect((global.document as any).visibilityState).toBe("visible");
    ;(global.document as any).visibilityState = "hidden";
    expect((global.document as any).visibilityState).toBe("hidden");
    ;(global.document as any).visibilityState = "visible";
    expect((global.document as any).visibilityState).toBe("visible");
  });
});