// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));

const { chain, mockFrom } = vi.hoisted(() => {
  const chain = { update: vi.fn(), eq: vi.fn(), select: vi.fn(), maybeSingle: vi.fn() };
  return { chain, mockFrom: vi.fn(() => chain) };
});
vi.mock("@/lib/supabase", () => ({
  supabase: { from: mockFrom },
  getOrCreateUser: vi.fn().mockResolvedValue("user-123"),
}));

import { getServerSession } from "next-auth";
import { PATCH } from "@/app/api/recipes/route";

const row = {
  id: "r1", title: "Sliders", ingredients: [], instructions: [], match_percentage: null,
  cooked_count: 1, last_cooked_at: "2026-12-22T00:00:00.000Z", rating: 4, created_at: "2026-12-18T00:00:00.000Z",
};
const patch = (body: unknown, url = "http://localhost/api/recipes?id=r1") =>
  PATCH(new NextRequest(url, { method: "PATCH", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  chain.update.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.select.mockReturnValue(chain);
  chain.maybeSingle.mockResolvedValue({ data: row, error: null });
  vi.mocked(getServerSession).mockResolvedValue({ user: { email: "test@example.com", name: "Test" } });
});

describe("PATCH /api/recipes", () => {
  it("returns 401 when not authenticated", async () => {
    vi.mocked(getServerSession).mockResolvedValueOnce(null);
    expect((await patch({ rating: 4 })).status).toBe(401);
  });

  it("saves the rating on the signed-in user's own recipe", async () => {
    const res = await patch({ rating: 4 });
    expect((await res.json()).recipe).toMatchObject({ id: "r1", rating: 4, cooked_count: 1 });
    expect(chain.update).toHaveBeenCalledWith({ rating: 4 });
    expect(chain.eq.mock.calls).toEqual([["id", "r1"], ["user_id", "user-123"]]);
  });

  it("ignores fields other than cooked and rating", async () => {
    await patch({ rating: null, title: "Hacked", user_id: "other" });
    expect(chain.update).toHaveBeenCalledWith({ rating: null });
  });

  it.each([{ rating: 0 }, { rating: 6 }, { rating: 2.5 }, { cooked_count: -1 }, { cooked_count: "2" }, { last_cooked_at: "soon" }, {}])(
    "rejects %j", async (body) => {
      expect((await patch(body)).status).toBe(400);
      expect(chain.update).not.toHaveBeenCalled();
    });

  it("returns 404 when the recipe isn't theirs", async () => {
    chain.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect((await patch({ rating: 3 })).status).toBe(404);
  });
});
