import { describe, it, expect } from "vitest";
import { callbackUrlFromLocation } from "@/lib/callbackUrl";

describe("callbackUrlFromLocation", () => {
  it("returns to the invite link after signing in", () => {
    expect(callbackUrlFromLocation("?callbackUrl=%2Fjoin%2FABC234")).toBe("/join/ABC234");
  });
  it("ignores other sites and falls back to the dashboard", () => {
    expect(callbackUrlFromLocation("?callbackUrl=https://evil.example")).toBe("/dashboard");
    expect(callbackUrlFromLocation("?callbackUrl=//evil.example")).toBe("/dashboard");
    expect(callbackUrlFromLocation("")).toBe("/dashboard");
  });
});
