// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockMaybeSingle, chain } = vi.hoisted(() => {
  const mockMaybeSingle = vi.fn();
  const chain: Record<string, unknown> = {};
  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.maybeSingle = mockMaybeSingle;
  return { mockMaybeSingle, chain };
});
vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn().mockReturnValue(chain) } }));

import { getPantryOwnerId, shortName } from "@/lib/pantryOwner";

describe("getPantryOwnerId", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uses the user's own pantry when they haven't joined one", async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: { pantry_owner_id: null }, error: null });
    expect(await getPantryOwnerId("me")).toBe("me");
  });

  it("uses the owner's pantry after joining a shared one", async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: { pantry_owner_id: "nina" }, error: null });
    expect(await getPantryOwnerId("me")).toBe("nina");
  });

  it("throws instead of quietly showing the wrong pantry when the lookup fails", async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: { message: "down" } });
    await expect(getPantryOwnerId("me")).rejects.toThrow("down");
  });
});

describe("shortName", () => {
  it("uses the first name, then the email, then a fallback", () => {
    expect(shortName("Nina Rhone", "n@x.com")).toBe("Nina");
    expect(shortName(null, "sam.lee@x.com")).toBe("sam.lee");
    expect(shortName("  ", null)).toBe("Someone");
  });
});
