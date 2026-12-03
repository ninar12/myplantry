import { ai, GEMINI_MODEL } from "@/lib/gemini"
import { ThinkingLevel } from "@google/genai"
import { NextRequest, NextResponse, after } from "next/server"
import { parseRecipeText } from "@/lib/parseRecipeText"
import { parseAiJsonObject } from "@/lib/parseAiResponse"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { supabase, getOrCreateUser } from "@/lib/supabase"
import { checkLimit, limitReachedResponse } from "@/lib/subscription"
import { reserveAiUsage, checkAiUsageAnomaly, aiUsageLimitResponse, aiRateLimitResponse } from "@/lib/aiUsage"

export const maxDuration = 30


interface RecipeJsonLd {
  "@type"?: string | string[]
  name?: string
  recipeIngredient?: string[]
  recipeInstructions?: Array<{ text?: string } | string> | string
}

function extractJsonLdRecipe(html: string): { title: string; ingredients: string[]; instructions: string[] } | null {
  const scriptMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  for (const match of scriptMatches) {
    try {
      const json = JSON.parse(match[1])
      const candidates: RecipeJsonLd[] = Array.isArray(json)
        ? json
        : json["@graph"]
          ? json["@graph"]
          : [json]

      for (const item of candidates) {
        const type = item["@type"]
        const isRecipe = type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))
        if (!isRecipe || !item.name || !item.recipeIngredient?.length) continue

        let instructions: string[] = []
        if (Array.isArray(item.recipeInstructions)) {
          instructions = item.recipeInstructions
            .map((s) => (typeof s === "string" ? s : s.text ?? ""))
            .filter(Boolean)
        } else if (typeof item.recipeInstructions === "string") {
          instructions = item.recipeInstructions.split(/\n+/).filter(Boolean)
        }
        if (!instructions.length) continue

        return { title: item.name, ingredients: item.recipeIngredient, instructions }
      }
    } catch {}
  }
  return null
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 6000)
}

async function saveAndReturn(
  userId: string,
  title: string,
  ingredients: string[],
  instructions: string[],
) {
  const { data, error } = await supabase
    .from("saved_recipes")
    .insert({ user_id: userId, title, ingredients, instructions, match_percentage: null })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({
    recipe: {
      id: data.id,
      title: data.title,
      ingredients: data.ingredients,
      instructions: data.instructions,
      match_percentage: undefined,
      created_at: data.created_at,
    },
  })
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const userId = await getOrCreateUser(session.user.email, session.user.name)

  const { allowed, plan, limit } = await checkLimit(userId, "saved_recipes")
  if (!allowed) return limitReachedResponse(plan, limit, "saved_recipes")

  const body: { url?: string; text?: string } = await req.json()

  if (body.url?.trim()) {
    let html: string
    try {
      const res = await fetch(body.url.trim(), {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Plantry/1.0)" },
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      html = await res.text()
    } catch (e) {
      return NextResponse.json(
        { error: `Could not fetch URL: ${(e as Error).message}` },
        { status: 422 },
      )
    }

    // Try structured data first — instant, no AI needed
    const jsonLd = extractJsonLdRecipe(html)
    if (jsonLd) return saveAndReturn(userId, jsonLd.title, jsonLd.ingredients, jsonLd.instructions)

    // Fall back to Gemini on stripped text
    const content = stripHtml(html)
    return runGemini(userId, content)
  }

  if (body.text?.trim()) {
    // Kitchen AI replies are usually laid out as title + ingredients + steps already.
    // Reading that directly saves instantly; only looser text needs a Gemini call.
    const text = body.text.trim()
    const parsed = parseRecipeText(text)
    if (parsed) return saveAndReturn(userId, parsed.title, parsed.ingredients, parsed.instructions)
    return runGemini(userId, text.slice(0, 6000))
  }

  return NextResponse.json({ error: "Provide either a url or text" }, { status: 400 })
}

async function runGemini(userId: string, content: string) {
  const reservation = await reserveAiUsage(userId, "recipe_import", 50)
  if (!reservation.allowed) {
    return reservation.reason === "rate_limit" ? aiRateLimitResponse() : aiUsageLimitResponse()
  }

  const geminiPrompt = `Extract the recipe from the following content (it may be a web page or a cooking assistant's chat reply; if it contains several recipes, extract the first complete one) and return ONLY a raw JSON object — no markdown fences, no extra text:
{
  "title": "Recipe name",
  "ingredients": ["1 cup flour", "2 eggs"],
  "instructions": ["Step 1 description", "Step 2 description"]
}

If no recipe is found, return: {"error": "no recipe found"}

Content:
${content}`

  // Same pattern as /api/chat: a transient Gemini failure used to throw straight out
  // of the handler as an unparseable 500. Return a clean JSON error instead so the
  // import modal and the chat "Save recipe" button can show a friendly message.
  // Extraction is copying, not reasoning: low thinking and JSON mode make it several
  // times faster. If the model rejects that config, retry once with the defaults.
  const generate = (fast: boolean) =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ parts: [{ text: geminiPrompt }] }],
      config: fast
        ? { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : undefined,
    })

  let raw: string
  try {
    let response
    try {
      response = await generate(true)
    } catch (e) {
      console.error("recipe import fast Gemini call failed, retrying with defaults:", e)
      response = await generate(false)
    }
    raw = response.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}"
  } catch (e) {
    console.error("recipe import Gemini error:", e)
    return NextResponse.json(
      { error: "The AI is temporarily unavailable — please try again in a moment." },
      { status: 503 },
    )
  }

  // The anomaly check only alerts; run it after the response instead of making the
  // user wait for it.
  try {
    after(() => checkAiUsageAnomaly(userId))
  } catch {
    void checkAiUsageAnomaly(userId)
  }

  const parsed = parseAiJsonObject(raw) as {
    title?: string
    ingredients?: string[]
    instructions?: string[]
    error?: string
  }

  if (parsed.error || !parsed.title || !parsed.ingredients || !parsed.instructions) {
    return NextResponse.json(
      { error: "Could not extract a recipe from this content" },
      { status: 422 },
    )
  }

  return saveAndReturn(userId, parsed.title, parsed.ingredients, parsed.instructions)
}
