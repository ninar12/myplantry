import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { authOptions } from "@/lib/auth"
import { supabase, getOrCreateUser } from "@/lib/supabase"
import { shortName } from "@/lib/pantryOwner"
import JoinLanding from "@/components/JoinLanding"

export const dynamic = "force-dynamic"

const JOIN_ERRORS: Record<string, string> = {
  self: "This is your own invite link. Send it to your roommate so they can join.",
  already_member: "You're already in a shared pantry. Leave it from your profile to join this one.",
  has_members: "Someone already shares your pantry, so you can't join another one.",
  full: "This pantry already has 5 people.",
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="min-h-dvh flex items-center justify-center px-6 bg-[#fbf9f5]">
      <div className="max-w-sm w-full bg-white rounded-2xl shadow-sm border border-[#003527]/10 p-6 text-center">
        <h1 className="text-lg font-bold text-[#003527] mb-2">{title}</h1>
        <p className="text-sm text-[#003527]/60 mb-5">{body}</p>
        <Link
          href="/dashboard"
          className="inline-block px-5 py-2.5 rounded-xl bg-[#003527] text-white text-sm font-semibold hover:bg-[#2b6954] transition-colors">
          Go to my pantry
        </Link>
      </div>
    </div>
  )
}

// The link a pantry owner texts their roommate. Signed out: one-tap sign in that
// comes straight back here. Signed in: join and land on the shared pantry.
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const normalized = decodeURIComponent(code).trim().toUpperCase()

  const { data: owner } = await supabase
    .from("users")
    .select("id, name, email, pantry_owner_id")
    .eq("pantry_invite_code", normalized)
    .maybeSingle()

  if (!owner || owner.pantry_owner_id) {
    return <Message title="This invite link doesn't work" body="Ask for a new link from whoever shared it." />
  }
  const ownerName = shortName(owner.name, owner.email)

  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return <JoinLanding ownerName={ownerName} returnTo={`/join/${encodeURIComponent(normalized)}`} />
  }

  const userId = await getOrCreateUser(session.user.email, session.user.name)

  // Opening the link again after joining just goes to the pantry.
  const { data: me } = await supabase.from("users").select("pantry_owner_id").eq("id", userId).single()
  if (me?.pantry_owner_id === owner.id) redirect("/dashboard")

  const { data: result, error } = await supabase.rpc("join_shared_pantry", {
    p_user_id: userId,
    p_code: normalized,
  })
  if (error) {
    console.error("join_shared_pantry error:", error)
    return <Message title="Something went wrong" body="We couldn't join that pantry. Try the link again in a moment." />
  }
  if (result !== "ok") {
    return <Message title="Couldn't join" body={JOIN_ERRORS[result as string] ?? "That invite link doesn't work."} />
  }

  redirect(`/dashboard?joined=${encodeURIComponent(ownerName)}`)
}
