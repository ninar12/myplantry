import { ai, GEMINI_MODEL } from "@/lib/gemini"
import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { supabase, getOrCreateUser } from "@/lib/supabase"
import { getPantryItems, formatPantryForPrompt } from "@/lib/pantryItems"
import { getPantryOwnerId } from "@/lib/pantryOwner"
import { reserveAiUsage, checkAiUsageAnomaly, aiUsageLimitResponse, aiRateLimitResponse } from "@/lib/aiUsage"
import { keepAlive } from "@/lib/keepAlive"

// Gemini replies can take well over Vercel's 10s Hobby default. 60s is the most every
// plan allows, so a slow reply still finishes and gets saved.
export const maxDuration = 60


interface Message {
  role: "user" | "assistant"
  content: string
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const userId = await getOrCreateUser(session.user.email, session.user.name)

  const { messages }: { messages: Message[] } = await req.json()

  // Read the pantry fresh from the database on every message rather than trusting a
  // list sent by the browser, which is only loaded once when the app opens. That way
  // items added, scanned, edited or removed since (on any device) are always included.
  let pantryContext: string
  try {
    pantryContext = formatPantryForPrompt(await getPantryItems(await getPantryOwnerId(userId)))
  } catch (e) {
    console.error("chat pantry load error:", e)
    return NextResponse.json(
      { error: "Couldn't load your pantry — please try again in a moment." },
      { status: 503 }
    )
  }

  // Reserved after the pantry loads, so a failed load doesn't use up a chat.
  const reservation = await reserveAiUsage(userId, "chat", 100)
  if (!reservation.allowed) {
    return reservation.reason === "rate_limit" ? aiRateLimitResponse() : aiUsageLimitResponse()
  }

  const systemInstruction = `You are a friendly and knowledgeable cooking consultant. The user's current pantry:

${pantryContext}

This list is up to date as of this message. If earlier messages in the conversation mention items that are no longer listed, the user has used or removed them since; go by this list.

Give practical, specific cooking advice. Reference actual items from their pantry when relevant. Keep responses concise and conversational.`

  const history = messages.slice(0, -1).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }))

  const lastMessage = messages[messages.length - 1]

  // Save the question before calling Gemini. If the phone drops the connection while
  // the AI is thinking, the conversation still has the question, and the client can
  // tell from history that a reply is on its way.
  const { error: saveUserError } = await supabase
    .from("chat_messages")
    .insert({ user_id: userId, role: "user", content: lastMessage.content })
  if (saveUserError) console.error("chat save error (user):", saveUserError)

  // Everything from here runs to completion even if the user leaves the app: the reply
  // is generated and saved server-side, and shows up from /api/chat/history on return.
  const work = (async (): Promise<string | null> => {
    let reply: string
    try {
      const chat = ai.chats.create({
        model: GEMINI_MODEL,
        config: { systemInstruction },
        history,
      })

      const response = await chat.sendMessage({ message: lastMessage.content })
      await checkAiUsageAnomaly(userId)
      reply =
        response.candidates?.[0]?.content?.parts?.[0]?.text ??
        "Sorry, I couldn't generate a response."
    } catch (e) {
      // Gemini is intermittently flaky (timeouts, transient 503s, etc.).
      console.error("chat Gemini error:", e)
      return null
    }

    // Saved as its own statement after the question, so it always gets a later
    // created_at and sorts after the question in /api/chat/history.
    const { error } = await supabase
      .from("chat_messages")
      .insert({ user_id: userId, role: "assistant", content: reply })
    if (error) console.error("chat save error (assistant):", error)
    return reply
  })()

  const reply = await keepAlive(work)
  if (reply === null) {
    return NextResponse.json(
      { error: "The AI is temporarily unavailable — please try again in a moment." },
      { status: 503 }
    )
  }
  return NextResponse.json({ reply })
}
