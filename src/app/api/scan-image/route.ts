import { CATEGORY_PROMPT_LIST, normalizeCategory, storageFor } from "@/lib/categories";
import { NextRequest, NextResponse } from "next/server";
import { parseAiJsonArray } from "@/lib/parseAiResponse";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { supabase, getOrCreateUser } from "@/lib/supabase";
import { getUserPlan, limitReachedResponse } from "@/lib/subscription";
import { ai, GEMINI_MODEL, GEMINI_FALLBACK_MODEL } from "@/lib/gemini";
import { reserveAiUsage, checkAiUsageAnomaly, aiUsageLimitResponse, aiRateLimitResponse } from "@/lib/aiUsage";
import { keepAlive } from "@/lib/keepAlive";
import { splitScannedItems } from "@/lib/scanDedupe";
import { getPantryOwnerId, shortName } from "@/lib/pantryOwner";

// A receipt or fridge photo can take Gemini 10–30s (more with the fallback retry).
// 60s is the most every Vercel plan allows, so the scan isn't cut off mid-way.
export const maxDuration = 60;

type ScannedItem = {
  name: string;
  category: string;
  quantity: number;
  expiration_date: string;
  location: "fridge" | "pantry" | "freezer";
};

const PROMPTS = {
  receipt: `You are a grocery receipt parser. Extract every food or household item purchased.
- Ignore store name, totals, taxes, loyalty points, cashier info, and non-food items
- Decode abbreviations common on receipts (e.g. "BANA" → "Bananas", "2% MLK" → "2% Milk", "CHKN BRST" → "Chicken Breast")
- Use the quantity/weight shown on the receipt when available; otherwise default to 1
- If a line item is a multipack (e.g. "6PK EGGS"), set quantity to 6 and name to "Eggs"`,

  fridge: `You are a kitchen inventory scanner. Identify every visible food item in this fridge or pantry photo.
- Name each item specifically (e.g. "Greek Yogurt" not just "Yogurt", "Cheddar Cheese" not just "Cheese")
- Estimate visible quantity (number of bottles, bags, containers) — use 1 if unclear
- Include condiments, beverages, produce, and leftovers in containers if identifiable
- Skip non-food items and anything too blurry to identify confidently`,

  handwritten: `You are a handwritten grocery list reader. Transcribe every item the user wrote.
- Correct obvious spelling mistakes (e.g. "mlk" → "Milk", "tmoatos" → "Tomatoes")
- Preserve any quantities written beside items (e.g. "3 apples" → quantity: 3, name: "Apples")
- If a quantity is written as a fraction or weight (e.g. "½ lb butter"), normalize to a whole number (quantity: 1)
- Ignore doodles, checkmarks, crossed-out items, and non-food text`,
};

const SHARED_OUTPUT_INSTRUCTIONS = `
Return ONLY a raw JSON array — no markdown fences, no explanation, no extra text.
Each object must have exactly these fields:
  "name": string            — specific, human-readable item name
  "category": string        — exactly one of: ${CATEGORY_PROMPT_LIST}
  "quantity": number        — whole number, minimum 1
  "shelf_life_days": number — typical days this item stays fresh from today
                              (examples: fresh berries 3, leafy greens 5, milk 10, yogurt 14,
                               raw chicken 2, ground beef 2, eggs 21, hard cheese 30,
                               bread 5, cooked grains 5, canned goods 730, pantry staples 365,
                               frozen items 180, condiments 180, beverages 14)
  "location": string        — where this item is typically stored: "fridge", "pantry", or "freezer"
                              (examples: produce/dairy/meat/beverages → "fridge",
                               grains/canned goods/condiments/snacks/pantry staples → "pantry",
                               frozen items → "freezer")

If you cannot confidently identify any items, return an empty array: []`;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);
  const plan = await getUserPlan(userId);
  if (plan === "free") return limitReachedResponse(plan, null, "scan_image");

  const reservation = await reserveAiUsage(userId, "scan_image", 50);
  if (!reservation.allowed) {
    return reservation.reason === "rate_limit" ? aiRateLimitResponse() : aiUsageLimitResponse();
  }

  let body: { image?: unknown; mimeType?: unknown; type?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "That photo couldn't be read. Try a smaller photo." }, { status: 400 });
  }
  const { image, mimeType, type } = body;
  if (typeof image !== "string" || !image) {
    return NextResponse.json({ error: "No photo was received. Please try again." }, { status: 400 });
  }
  const imageType: keyof typeof PROMPTS =
    typeof type === "string" && type in PROMPTS ? (type as keyof typeof PROMPTS) : "receipt";
  const prompt = PROMPTS[imageType] + SHARED_OUTPUT_INSTRUCTIONS;

  const contents = [
    {
      parts: [
        { inlineData: { mimeType: typeof mimeType === "string" ? mimeType : "image/jpeg", data: image } },
        { text: prompt },
      ],
    },
  ];

  // The scan runs to completion server-side, including adding the items to the pantry,
  // so leaving the app mid-scan no longer loses the result: the items are in the pantry
  // when the user comes back. The response is the same shape the client always got,
  // plus `saved` (whether the server added them), which items it added, and which it
  // skipped as already in the pantry.
  const work = runScan(userId, shortName(session.user.name, session.user.email), contents);
  const result = await keepAlive(work);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 503 });
  }
  return NextResponse.json(result);
}

async function runScan(
  userId: string,
  adderName: string,
  contents: { parts: ({ inlineData: { mimeType: string; data: string } } | { text: string })[] }[],
): Promise<
  | { error: string }
  | { items: ScannedItem[]; saved: boolean; added: unknown[]; duplicates: ScannedItem[] }
> {
  // Previously any Gemini failure was an uncaught exception: the route returned a bare
  // 500, the client couldn't parse it, and the scan silently added nothing. Now we retry
  // once on the fallback model and return a readable error if both fail.
  let raw: string;
  try {
    let response;
    try {
      response = await ai.models.generateContent({ model: GEMINI_MODEL, contents });
    } catch (primaryError) {
      console.error(`scan-image Gemini error on ${GEMINI_MODEL}, retrying on ${GEMINI_FALLBACK_MODEL}:`, primaryError);
      response = await ai.models.generateContent({ model: GEMINI_FALLBACK_MODEL, contents });
    }
    raw = response.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  } catch (e) {
    console.error("scan-image Gemini error:", e);
    return { error: "The AI scanner is temporarily unavailable. Please try again in a moment." };
  }
  await checkAiUsageAnomaly(userId);

  const parsed = parseAiJsonArray(raw);
  const now = Date.now();

  const items: ScannedItem[] = parsed.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const entry = item as Record<string, unknown>;
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    if (!name) return [];
    const shelfLifeDays =
      typeof entry.shelf_life_days === "number" && entry.shelf_life_days > 0 ? entry.shelf_life_days : 7;
    const quantity =
      typeof entry.quantity === "number" && entry.quantity >= 1 ? Math.round(entry.quantity) : 1;
    return [{
      name,
      category: normalizeCategory(typeof entry.category === "string" ? entry.category : null, name),
      quantity,
      expiration_date: new Date(now + shelfLifeDays * 24 * 60 * 60 * 1000).toISOString(),
      location: storageFor(
        name,
        entry.location === "pantry" || entry.location === "freezer" ? entry.location : "fridge",
        typeof entry.category === "string" ? entry.category : null,
      ),
    }];
  });

  if (items.length === 0) return { items, saved: true, added: [], duplicates: [] };

  // Scanned items go into the shared pantry when the user has joined one.
  let ownerId: string;
  try {
    ownerId = await getPantryOwnerId(userId);
  } catch (e) {
    console.error("scan-image pantry owner lookup error:", e);
    return { items, saved: false, added: [], duplicates: [] };
  }

  const { data: existing, error: existingError } = await supabase
    .from("pantry_items")
    .select("name")
    .eq("user_id", ownerId);
  if (existingError) {
    // Can't check for duplicates, so don't add anything; the client falls back to
    // adding the items itself the way it used to.
    console.error("scan-image pantry lookup error:", existingError);
    return { items, saved: false, added: [], duplicates: [] };
  }

  const { fresh, duplicates } = splitScannedItems(
    items,
    (existing ?? []).map((r: { name: string }) => r.name),
  );

  let added: unknown[] = [];
  if (fresh.length > 0) {
    const { data, error } = await supabase
      .from("pantry_items")
      .insert(fresh.map((i) => ({ user_id: ownerId, added_by: userId, ...i, opened: false })))
      .select();
    if (error) {
      console.error("scan-image pantry insert error:", error);
      return { items, saved: false, added: [], duplicates: [] };
    }
    added = (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      amount: row.amount ?? undefined,
      opened: row.opened,
      expiration_date: new Date(row.expiration_date).toISOString(),
      location: row.location,
      added_by_name: adderName,
    }));
  }

  return { items, saved: true, added, duplicates };
}
