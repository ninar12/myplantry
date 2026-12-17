// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/pantryOwner", async (orig) => ({
  ...(await orig<typeof import("@/lib/pantryOwner")>()),
  getPantryOwnerId: vi.fn(async (id: string) => id),
}));
vi.mock("@/lib/aiUsage", () => ({
  reserveAiUsage: vi.fn().mockResolvedValue({ allowed: true }),
  checkAiUsageAnomaly: vi.fn().mockResolvedValue(undefined),
  aiUsageLimitResponse: vi.fn(),
  aiRateLimitResponse: vi.fn(),
}));

const { mockFrom, mockOrder, mockInsert, mockCreate, mockSend } = vi.hoisted(() => {
  const mockOrder = vi.fn();
  const mockInsert = vi.fn().mockResolvedValue({ error: null });
  const chain: Record<string, unknown> = {};
  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.order = mockOrder;
  chain.insert = mockInsert;
  const mockFrom = vi.fn().mockReturnValue(chain);
  const mockSend = vi.fn().mockResolvedValue({
    candidates: [{ content: { parts: [{ text: "Make an omelette!" }] } }],
  });
  const mockCreate = vi.fn().mockReturnValue({ sendMessage: mockSend });
  return { mockFrom, mockOrder, mockInsert, mockCreate, mockSend };
});

vi.mock("@/lib/supabase", () => ({
  supabase: { from: mockFrom },
  getOrCreateUser: vi.fn().mockResolvedValue("user-123"),
}));
vi.mock("@/lib/gemini", () => ({ ai: { chats: { create: mockCreate } }, GEMINI_MODEL: "test-model" }));

import { getServerSession } from "next-auth";
import { reserveAiUsage } from "@/lib/aiUsage";
import { POST } from "@/app/api/chat/route";

const inDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

function chatReq(body: unknown) {
  return new NextRequest("http://localhost/api/chat", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function systemInstruction(): string {
  return mockCreate.mock.calls.at(-1)![0].config.systemInstruction;
}

describe("POST /api/chat pantry context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getServerSession).mockResolvedValue({ user: { email: "a@b.c", name: "A" } } as never);
    mockInsert.mockResolvedValue({ error: null });
  });

  it("reads the pantry from the database on every message, ignoring any list the browser sends", async () => {
    mockOrder.mockResolvedValueOnce({
      data: [{ id: "1", name: "Eggs", category: "dairy", quantity: 6, amount: null, opened: false, expiration_date: inDays(5), location: "fridge" }],
      error: null,
    });
    const res = await POST(chatReq({
      messages: [{ role: "user", content: "What can I make?" }],
      pantryItems: [{ id: "old", name: "Stale Bread", category: "bakery", quantity: 1, opened: false, expiration_date: inDays(2), location: "pantry" }],
    }));
    expect(res.status).toBe(200);
    expect(mockFrom).toHaveBeenCalledWith("pantry_items");
    expect(systemInstruction()).toContain("- Eggs (x6, dairy, fridge, 5 days left)");
    expect(systemInstruction()).not.toContain("Stale Bread");

    // Item added (e.g. by a receipt scan) before the next message shows up right away.
    mockOrder.mockResolvedValueOnce({
      data: [
        { id: "1", name: "Eggs", category: "dairy", quantity: 6, amount: null, opened: false, expiration_date: inDays(5), location: "fridge" },
        { id: "2", name: "Spinach", category: "produce", quantity: 1, amount: "1 bag", opened: true, expiration_date: inDays(2), location: "fridge" },
      ],
      error: null,
    });
    await POST(chatReq({ messages: [{ role: "user", content: "And now?" }] }));
    expect(systemInstruction()).toContain("- Spinach (1 bag, produce, fridge, opened, 2 days left)");
  });

  it("says the pantry is empty when the user has no items", async () => {
    mockOrder.mockResolvedValueOnce({ data: [], error: null });
    await POST(chatReq({ messages: [{ role: "user", content: "Hi" }] }));
    expect(systemInstruction()).toContain("No items in pantry.");
  });

  it("returns 503 without using a chat when the pantry can't be loaded", async () => {
    mockOrder.mockResolvedValueOnce({ data: null, error: { message: "db down" } });
    const res = await POST(chatReq({ messages: [{ role: "user", content: "Hi" }] }));
    expect(res.status).toBe(503);
    expect(reserveAiUsage).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });
});
