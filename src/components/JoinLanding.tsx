"use client"

import Link from "next/link"
import { signIn } from "next-auth/react"
import { ShoppingBasket } from "lucide-react"

export default function JoinLanding({ ownerName, returnTo }: { ownerName: string; returnTo: string }) {
  return (
    <div className="min-h-dvh flex items-center justify-center px-6 bg-[#fbf9f5]">
      <div className="max-w-sm w-full bg-white rounded-2xl shadow-sm border border-[#003527]/10 p-6 text-center">
        <div className="w-16 h-16 bg-[#2b6954]/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <ShoppingBasket className="w-7 h-7 text-[#003527]" />
        </div>
        <h1 className="text-xl font-bold text-[#003527] mb-2">{ownerName} shared their pantry with you</h1>
        <p className="text-sm text-[#003527]/60 mb-6">
          See what&apos;s in the kitchen, what&apos;s about to go off, and add what you buy. It&apos;s free.
        </p>
        <button
          onClick={() => signIn("google", { callbackUrl: returnTo })}
          className="w-full py-3 rounded-xl bg-[#003527] text-white text-sm font-semibold hover:bg-[#2b6954] active:scale-[0.98] transition-all">
          Continue with Google
        </button>
        <Link
          href={`/auth/signup?callbackUrl=${encodeURIComponent(returnTo)}`}
          className="block mt-3 py-2.5 text-sm font-medium text-[#003527]/60 hover:text-[#003527] transition-colors">
          Use email instead
        </Link>
      </div>
    </div>
  )
}
