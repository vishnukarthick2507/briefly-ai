import { describe, expect, it } from "vitest";
import { maskContactDetails, maskEmails } from "@/lib/server/privacy";

describe("public admin privacy", () => {
  it("hides email addresses wherever they appear", () => {
    expect(maskEmails("Sent to maya.f@bakery.co.in today")).toBe("Sent to m•••@••• today");
    const masked = JSON.stringify(
      maskContactDetails({ a: [{ ownerEmail: "maya@bakery.com" }], last_error: "bounce: raj@shop.org" }),
    );
    expect(masked).not.toMatch(/bakery|shop\.org/);
  });

  it("keeps only the last two digits of a phone number", () => {
    expect(maskContactDetails({ phone: "+91 98765 43210" })).toEqual({ phone: "•••••• 10" });
  });

  it("leaves other values and the sample team addresses unchanged", () => {
    const value = { id: "a1", count: 3, missing: null, email: "team1@briefly-ai.demo", phone: "" };
    expect(maskContactDetails(value)).toEqual(value);
  });
});
