"use client"

import { useEffect, useState } from "react"
import { Users, Link2, Check, Loader2, Share2, Eye } from "lucide-react"

interface ShareState {
  role: "solo" | "owner" | "member"
  ownerName: string | null
  code: string | null
  members: { id: string; name: string }[]
}

// Profile card for sharing your pantry with a roommate: make an invite link, see
// who's in, remove someone, or leave a pantry you joined.
export default function SharePantryCard() {
  const [state, setState] = useState<ShareState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)

  useEffect(() => {
    fetch("/api/pantry-share")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setState(data))
      .catch(() => {})
  }, [])

  const act = async (body: Record<string, string>) => {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/pantry-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.")
      setState(data)
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const link = state?.code ? `${window.location.origin}/join/${state.code}` : null

  const shareLink = async () => {
    if (!link) return
    const text = "I put our groceries in MyPlantry. Join my pantry so we both see what we have:"
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join my pantry", text, url: link })
        return
      } catch {
        // Cancelled or unsupported: fall through to copying.
      }
    }
    await navigator.clipboard?.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!state) return null

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-[#003527]/10 p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-7 h-7 rounded-xl bg-[#2b6954]/15 flex items-center justify-center">
          <Users className="w-3.5 h-3.5 text-[#003527]" />
        </div>
        <h2 className="font-semibold text-[#003527]">Share your pantry</h2>
      </div>

      {state.role === "member" ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-[#003527]/70">
            You share <span className="font-semibold text-[#003527]">{state.ownerName}</span>&apos;s pantry.
            Anything either of you adds shows up for both.
          </p>
          {confirmLeave ? (
            <div className="rounded-xl bg-red-50 p-3 text-sm text-red-600 flex flex-col gap-2">
              <span>Leave and start your own empty pantry? Items stay with {state.ownerName}.</span>
              <div className="flex gap-2">
                <button
                  onClick={async () => { if (await act({ action: "leave" })) window.location.reload() }}
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-red-500 text-white font-semibold disabled:opacity-60">
                  Leave
                </button>
                <button
                  onClick={() => setConfirmLeave(false)}
                  className="px-4 py-2 rounded-xl text-[#003527]/60 hover:bg-[#003527]/5">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirmLeave(true)}
              className="self-start px-3 py-2 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 transition-colors">
              Leave shared pantry
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-[#003527]/70">
            Send a link to your roommate. They sign in and see the same pantry as you, and either of you can add, scan or edit.
          </p>

          {link ? (
            <>
              <div className="flex items-center gap-2 bg-[#f5f3ef] rounded-xl px-4 py-2.5">
                <Link2 className="w-4 h-4 text-[#003527]/40 flex-shrink-0" />
                <span className="text-sm text-[#003527] truncate">{link}</span>
              </div>
              <button
                onClick={shareLink}
                className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#003527] text-white text-sm font-semibold hover:bg-[#2b6954] active:scale-[0.98] transition-all">
                {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                {copied ? "Link copied" : "Send invite link"}
              </button>
            </>
          ) : (
            <button
              onClick={() => act({ action: "invite" })}
              disabled={busy}
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#003527] text-white text-sm font-semibold hover:bg-[#2b6954] active:scale-[0.98] transition-all disabled:opacity-60">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
              Invite roommate
            </button>
          )}

          <a
            href="/dashboard?preview=roommate"
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-medium text-[#003527]/70 border border-[#003527]/15 hover:bg-[#003527]/5 transition-colors">
            <Eye className="w-4 h-4" />
            Preview roommate view
          </a>

          {state.members.length > 0 && (
            <div className="flex flex-col gap-1.5 mt-1">
              <p className="text-xs font-semibold text-[#003527]/50 uppercase tracking-wide">Sharing with</p>
              {state.members.map((m) => (
                <div key={m.id} className="flex items-center justify-between bg-[#f5f3ef] rounded-xl px-4 py-2.5">
                  <span className="text-sm text-[#003527]">{m.name}</span>
                  <button
                    onClick={() => act({ action: "remove", memberId: m.id })}
                    disabled={busy}
                    className="text-xs font-medium text-red-500 px-2 py-1 rounded-lg hover:bg-red-50 transition-colors">
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-red-500 mt-3">{error}</p>}
    </div>
  )
}
