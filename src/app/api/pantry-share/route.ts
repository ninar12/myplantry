import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { NextRequest, NextResponse } from "next/server"
import { supabase, getOrCreateUser } from "@/lib/supabase"
import { shortName } from "@/lib/pantryOwner"

export const dynamic = "force-dynamic"

// No 0/O or 1/I, so a code read out loud or typed from a text is hard to get wrong.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("")
}

const JOIN_ERRORS: Record<string, string> = {
  not_found: "That code didn't match a pantry. Check it and try again.",
  self: "That's your own code. Send it to your roommate so they can join.",
  already_member: "You're already in a shared pantry. Leave it first to join another.",
  has_members: "Someone has joined your pantry, so you can't join another. Remove them first.",
  full: "That pantry already has 5 people.",
}

type UserRow = {
  id: string
  name: string | null
  email: string
  pantry_owner_id: string | null
  pantry_invite_code: string | null
}

async function loadMe(userId: string): Promise<UserRow> {
  const { data, error } = await supabase
    .from("users")
    .select("id, name, email, pantry_owner_id, pantry_invite_code")
    .eq("id", userId)
    .single()
  if (error) throw new Error(error.message)
  return data as UserRow
}

// What the profile page shows: whether you share, with whom, and your invite code.
async function shareState(userId: string) {
  const me = await loadMe(userId)

  if (me.pantry_owner_id) {
    const { data: owner, error } = await supabase
      .from("users")
      .select("name, email")
      .eq("id", me.pantry_owner_id)
      .single()
    if (error) throw new Error(error.message)
    return {
      role: "member" as const,
      ownerName: shortName(owner.name, owner.email),
      code: null,
      members: [],
    }
  }

  const { data: members, error } = await supabase
    .from("users")
    .select("id, name, email")
    .eq("pantry_owner_id", userId)
  if (error) throw new Error(error.message)

  return {
    role: (members?.length ? "owner" : "solo") as "owner" | "solo",
    ownerName: null,
    code: me.pantry_invite_code,
    members: (members ?? []).map((m) => ({ id: m.id, name: shortName(m.name, m.email) })),
  }
}

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const userId = await getOrCreateUser(session.user.email, session.user.name)

  try {
    return NextResponse.json(await shareState(userId))
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const userId = await getOrCreateUser(session.user.email, session.user.name)

  let body: { action?: unknown; code?: unknown; memberId?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }

  try {
    if (body.action === "invite") {
      const me = await loadMe(userId)
      if (me.pantry_owner_id) {
        return NextResponse.json(
          { error: "You're in someone else's pantry. Ask them for their code." },
          { status: 400 }
        )
      }
      if (!me.pantry_invite_code) {
        // Codes are unique; on the rare clash just try another.
        let saved = false
        for (let attempt = 0; attempt < 5 && !saved; attempt++) {
          const { error } = await supabase
            .from("users")
            .update({ pantry_invite_code: newCode() })
            .eq("id", userId)
          if (!error) saved = true
          else if (error.code !== "23505") throw new Error(error.message)
        }
        if (!saved) throw new Error("Couldn't create an invite code. Try again.")
      }
      return NextResponse.json(await shareState(userId))
    }

    if (body.action === "join") {
      if (typeof body.code !== "string" || !body.code.trim()) {
        return NextResponse.json({ error: "Enter an invite code." }, { status: 400 })
      }
      const { data: result, error } = await supabase.rpc("join_shared_pantry", {
        p_user_id: userId,
        p_code: body.code,
      })
      if (error) throw new Error(error.message)
      if (result !== "ok") {
        return NextResponse.json(
          { error: JOIN_ERRORS[result as string] ?? "Couldn't join that pantry." },
          { status: 400 }
        )
      }
      return NextResponse.json(await shareState(userId))
    }

    if (body.action === "leave") {
      // Items you added stay in the shared pantry; you start a fresh one of your own.
      const { error } = await supabase
        .from("users")
        .update({ pantry_owner_id: null })
        .eq("id", userId)
      if (error) throw new Error(error.message)
      return NextResponse.json(await shareState(userId))
    }

    if (body.action === "remove") {
      if (typeof body.memberId !== "string") {
        return NextResponse.json({ error: "Missing member" }, { status: 400 })
      }
      const { error } = await supabase
        .from("users")
        .update({ pantry_owner_id: null })
        .eq("id", body.memberId)
        .eq("pantry_owner_id", userId)
      if (error) throw new Error(error.message)
      return NextResponse.json(await shareState(userId))
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
