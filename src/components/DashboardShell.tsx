"use client"

import { useEffect, useState } from "react"
import { useSession, signOut } from "next-auth/react"
import Link from "next/link"
import Image from "next/image"
import {
  ShoppingBasket,
  ShoppingCart,
  BookOpen,
  MessageCircle,
  LogOut,
  Plus,
  X,
  ArrowLeft,
} from "lucide-react"
import PantryList from "@/components/PantryList"
import GroceryList from "@/components/GroceryList"
import SavedRecipes from "@/components/SavedRecipes"
import RecipeGenerator from "@/components/RecipeGenerator"
import CookingConsultant from "@/components/CookingConsultant"
import AddIngredient from "@/components/AddIngredient"
import BulkAddIngredients, { ScanReceiptButton } from "@/components/BulkAddIngredients"
import UpgradePrompt from "@/components/UpgradePrompt"
import ProfilePage from "@/components/ProfilePage"
import BugReportModal from "@/components/BugReportModal"
import { usePantry } from "@/context/PantryContext"

type Section = "pantry" | "grocery" | "recipes" | "chat" | "profile"

const NAV_ITEMS: { id: Section; label: string; icon: React.ElementType }[] = [
  { id: "pantry", label: "Pantry", icon: ShoppingBasket },
  { id: "recipes", label: "Recipes", icon: BookOpen },
  { id: "chat", label: "Chat", icon: MessageCircle },
  { id: "grocery", label: "Grocery", icon: ShoppingCart },
]

export default function DashboardShell({
  userName,
  joinedPantryOf = null,
  sharedPantryOf = null,
  previewingRoommate = false,
}: {
  userName?: string | null
  // Set right after someone joins a shared pantry from an invite link.
  joinedPantryOf?: string | null
  // Owner's name when this user is in someone else's pantry; they get the simple view.
  sharedPantryOf?: string | null
  // Owner looking at the roommate's simple view from Profile.
  previewingRoommate?: boolean
}) {
  const [active, setActive] = useState<Section>("pantry")
  // Where to go back to when leaving Profile.
  const [beforeProfile, setBeforeProfile] = useState<Section>("pantry")
  const openProfile = () => {
    if (active !== "profile") setBeforeProfile(active)
    setActive("profile")
  }
  const [showAdd, setShowAdd] = useState(false)
  const [addMode, setAddMode] = useState<"single" | "bulk">("single")
  // Which bulk option to open straight into (e.g. the receipt shortcut), or null for the picker
  const [bulkStart, setBulkStart] = useState<"receipt" | null>(null)
  const [showBetaBanner, setShowBetaBanner] = useState(!joinedPantryOf && !sharedPantryOf)
  const [showJoinedWelcome, setShowJoinedWelcome] = useState(!!joinedPantryOf)
  const [showBugReport, setShowBugReport] = useState(false)
  const { data: session } = useSession()

  // People who joined someone's pantry start in a simple view: just the pantry and a
  // big Add button. "More" reveals recipes, chat and grocery, and the choice is kept.
  const [showMore, setShowMore] = useState(false)
  useEffect(() => {
    if (!previewingRoommate) setShowMore(localStorage.getItem("plantry-show-more") === "1")
  }, [previewingRoommate])
  const toggleMore = (on: boolean) => {
    setShowMore(on)
    // A preview shouldn't change the owner's own saved choice.
    if (!previewingRoommate) localStorage.setItem("plantry-show-more", on ? "1" : "0")
    if (!on) setActive("pantry")
  }
  const simple = !!sharedPantryOf && !showMore
  // The simple view keeps just Pantry and Grocery in the nav.
  const navItems = simple ? NAV_ITEMS.filter((n) => n.id === "pantry" || n.id === "grocery") : NAV_ITEMS

  // Drop ?joined= so a refresh doesn't show the welcome again.
  useEffect(() => {
    if (joinedPantryOf) window.history.replaceState(null, "", "/dashboard")
  }, [joinedPantryOf])
  const { items, groceryItems, savedRecipes } = usePantry()

  const counts: Partial<Record<Section, number>> = {
    pantry: items.length,
    grocery: groceryItems.length,
    recipes: savedRecipes.length,
  }

  const now = Date.now() 
  const expiringItems = items.filter((item) => {
    const days = Math.ceil(
      (new Date(item.expiration_date).getTime() - now) /
        (1000 * 60 * 60 * 24),
    )
    return days >= 0 && days <= 3
  })
  const expiredItems = items.filter(
    (item) => new Date(item.expiration_date).getTime() < now,
  )

  const displayName = userName ?? session?.user?.name ?? null
  const displayEmail = session?.user?.email ?? null
  const avatarInitial =
    displayName?.[0]?.toUpperCase() ?? displayEmail?.[0]?.toUpperCase() ?? "?"

  return (
    <div className="flex min-h-screen bg-[#fbf9f5]">
      <UpgradePrompt />
      {/* ── Sidebar (desktop) ─────────────────────────────────────────── */}
      <aside className="hidden lg:flex flex-col fixed inset-y-0 left-0 w-60 bg-white border-r border-[#003527]/10 z-30">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-[#003527]/10">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 hover:opacity-80 transition-opacity">
            <Image src="/logo.png" alt="MyPlantry" width={32} height={32} className="rounded-xl" />
            <span className="font-bold text-lg tracking-tight text-[#003527]">
              MyPlantry
            </span>
          </Link>
        </div>

        {/* Nav items */}
        <nav className="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
          {navItems.map(({ id, label, icon: Icon }) => {
            const isActive = active === id
            const count = counts[id]
            return (
              <button
                key={id}
                onClick={() => setActive(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? "bg-[#003527] text-white shadow-sm"
                    : "text-[#003527]/60 hover:bg-[#003527]/5 hover:text-[#003527]"
                }`}>
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1 text-left">{label}</span>
                {count !== undefined && count > 0 && (
                  <span
                    className={`text-xs font-semibold px-1.5 py-0.5 rounded-full ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-[#003527]/10 text-[#003527]/60"
                    }`}>
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* User + sign out */}
        <div className="px-3 py-4 border-t border-[#003527]/10">
          <button
            onClick={openProfile}
            className="flex items-center gap-3 px-3 py-2 mb-1 w-full rounded-xl hover:bg-[#003527]/5 transition-colors text-left">
            <div className="w-8 h-8 rounded-full bg-[#2b6954]/15 flex items-center justify-center text-[#003527] font-bold text-sm flex-shrink-0">
              {avatarInitial}
            </div>
            <div className="flex-1 min-w-0">
              {displayName && (
                <p className="text-sm font-semibold text-[#003527] truncate">
                  {displayName}
                </p>
              )}
              {displayEmail && (
                <p className="text-xs text-[#003527]/40 truncate">
                  {displayEmail}
                </p>
              )}
            </div>
          </button>
          <button
            onClick={() => signOut()}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-[#003527]/50 hover:bg-red-50 hover:text-red-500 transition-colors">
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* ── Main area ─────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col lg:ml-60 min-h-screen">
        {/* Mobile top bar */}
        <header className="lg:hidden sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-[#003527]/10 px-4 py-3 flex items-center justify-between">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <Image src="/logo.png" alt="MyPlantry" width={28} height={28} className="rounded-xl" />
            <span className="font-bold text-lg tracking-tight text-[#003527]">
              MyPlantry
            </span>
          </Link>
          <button
            onClick={openProfile}
            className={`w-8 h-8 rounded-full flex items-center justify-center text-[#003527] font-bold text-sm transition-colors ${
              active === "profile"
                ? "bg-[#003527] text-white"
                : "bg-[#2b6954]/15"
            }`}
            aria-label="Profile">
            {avatarInitial}
          </button>
        </header>

        {/* Page content */}
        <main className="flex-1 px-4 py-6 pb-28 lg:pb-10 lg:px-8">
          {/* Beta banner */}
          {previewingRoommate && (
            <div className="flex items-center gap-3 rounded-2xl px-4 py-3 mb-5 text-sm bg-amber-50 border border-amber-200 text-amber-800">
              <span className="flex-1">
                <span className="font-semibold">Preview:</span> this is what your roommate sees.
                It&apos;s your real shared pantry, so anything you add here is really added.
              </span>
              <Link
                href="/dashboard"
                className="px-3 py-2 rounded-xl font-semibold bg-white border border-amber-200 hover:bg-amber-100 transition-colors flex-shrink-0">
                Exit preview
              </Link>
            </div>
          )}

          {/* First visit after joining a shared pantry: say where they are and how to add */}
          {showJoinedWelcome && active === "pantry" && (
            <div className="flex items-start gap-3 rounded-2xl px-4 py-4 mb-5 bg-white border border-[#003527]/10 shadow-sm">
              <div className="flex-1">
                <p className="font-semibold text-[#003527]">
                  You&apos;re in {joinedPantryOf}&apos;s pantry 🎉
                </p>
                <p className="text-sm text-[#003527]/60 mt-0.5">
                  {items.length > 0
                    ? `${items.length} item${items.length === 1 ? "" : "s"} already here. `
                    : ""}
                  Add what you buy and you&apos;ll both see it.
                </p>
                {!simple && <button
                  onClick={() => { setShowJoinedWelcome(false); setAddMode("single"); setShowAdd(true) }}
                  className="mt-3 flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#003527] text-white hover:bg-[#2b6954] active:scale-[0.98] transition-all">
                  <Plus className="w-4 h-4" />
                  Add something
                </button>}
              </div>
              <button
                onClick={() => setShowJoinedWelcome(false)}
                className="p-1 rounded-lg hover:bg-black/5 transition-colors flex-shrink-0 text-[#003527]/50"
                aria-label="Dismiss welcome">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {showBetaBanner && (
            <div
              className="flex items-center gap-3 rounded-2xl px-4 py-3 mb-5 text-sm"
              style={{ background: "#cce6d9", color: "#003527" }}
            >
              <span className="flex-1">
                🌱 You&apos;re testing an early beta — some things may be slow or a little
                rough.{" "}
                <button
                  onClick={() => setShowBugReport(true)}
                  className="font-semibold underline underline-offset-2 hover:opacity-80 transition-opacity">
                  Found something? Report it here.
                </button>
              </span>
              <button
                onClick={() => setShowBetaBanner(false)}
                className="p-1 rounded-lg hover:bg-black/5 transition-colors flex-shrink-0"
                aria-label="Dismiss banner">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Section header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              {active === "profile" && (
                <button
                  onClick={() => setActive(beforeProfile)}
                  className="-ml-2 mb-2 flex items-center gap-1.5 px-2 py-2.5 rounded-xl text-sm font-medium text-[#003527]/60 hover:text-[#003527] hover:bg-[#003527]/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary/30 transition-colors">
                  <ArrowLeft className="w-4 h-4" />
                  Back to {NAV_ITEMS.find((n) => n.id === beforeProfile)?.label ?? "Pantry"}
                </button>
              )}
              <h1 className="text-2xl font-bold text-[#003527] tracking-tight">
                {active === "pantry" &&
                  (sharedPantryOf
                    ? `${sharedPantryOf}'s pantry`
                    : `Hey${displayName ? ` ${displayName.split(" ")[0]}` : ""}!`)}
                {active === "grocery" && "Grocery List"}
                {active === "recipes" && "Recipes"}
                {active === "chat" && "Ask YourPlantry"}
                {active === "profile" && "Profile & Preferences"}
              </h1>
              <p className="text-[#003527]/50 text-sm mt-0.5">
                {active === "pantry" &&
                  (sharedPantryOf
                    ? "Shared with you. Add what you buy and you'll both see it."
                    : "Here's what's in your pantry.")}
                {active === "grocery" && "Items you need to pick up."}
                {active === "recipes" &&
                  "Generate and save recipes from your pantry."}
                {active === "chat" && "What do we need to cook?"}
                {active === "profile" && "Manage your account and preferences."}
              </p>
              {active === "pantry" && items.length > 0 && (
                <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                  {expiringItems.length > 0 && simple ? (
                    <span className="flex items-center gap-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-100 px-2.5 py-1 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                      {expiringItems.length} expiring soon
                    </span>
                  ) : expiringItems.length > 0 ? (
                    <button
                      onClick={() => setActive("recipes")}
                      className="flex items-center gap-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-100 px-2.5 py-1 rounded-full hover:bg-red-100 transition-colors">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                      {expiringItems.length} expiring soon — cook something?
                    </button>
                  ) : (
                    <span className="text-xs text-[#2b6954]/70 bg-[#2b6954]/8 border border-[#2b6954]/15 px-2.5 py-1 rounded-full font-medium">
                      ✓ Everything looks fresh
                    </span>
                  )}
                  {expiredItems.length > 0 && (
                    <span className="text-xs text-gray-400 bg-gray-100 px-2.5 py-1 rounded-full font-medium">
                      {expiredItems.length} expired
                    </span>
                  )}
                </div>
              )}
            </div>
            {active === "pantry" && !showAdd && !simple && (
              <button
                onClick={() => setShowAdd(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-sm self-start bg-[#003527] text-white hover:bg-[#2b6954] active:scale-[0.98]">
                <Plus className="w-4 h-4" />
                Add Item
              </button>
            )}
          </div>

          {/* Pantry */}
          {active === "pantry" && (
            <div className="flex flex-col gap-6">
              {simple && !showAdd && (
                <button
                  onClick={() => { setShowJoinedWelcome(false); setAddMode("single"); setShowAdd(true) }}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-base font-semibold shadow-sm bg-[#003527] text-white hover:bg-[#2b6954] active:scale-[0.98] transition-all">
                  <Plus className="w-5 h-5" />
                  Add or scan a receipt
                </button>
              )}
              {showAdd && (
                <div className="bg-white rounded-2xl shadow-sm border border-[#003527]/10 overflow-hidden">
                  {/* Header: title + close, then mode toggle */}
                  <div className="px-4 sm:px-5 pt-3 pb-4 border-b border-[#003527]/10">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="font-semibold text-[#003527] min-w-0">
                        Add to{" "}
                        {sharedPantryOf
                          ? `${sharedPantryOf}'s pantry`
                          : displayName
                          ? `${displayName.split(" ")[0]}'s Kitchen Stash`
                          : "Kitchen Stash"}
                      </h2>
                      <button
                        onClick={() => setShowAdd(false)}
                        aria-label="Close add item"
                        className="-mr-2 w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-[#003527]/50 hover:text-[#003527] hover:bg-[#003527]/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary/30 transition-colors">
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="flex gap-1 bg-[#003527]/5 p-1 rounded-xl w-fit">
                      <button
                        onClick={() => setAddMode("single")}
                        className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          addMode === "single"
                            ? "bg-[#003527] text-white shadow-sm"
                            : "text-[#003527]/60 hover:text-[#003527]"
                        }`}>
                        Single
                      </button>
                      <button
                        onClick={() => { setBulkStart(null); setAddMode("bulk") }}
                        className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          addMode === "bulk"
                            ? "bg-[#003527] text-white shadow-sm"
                            : "text-[#003527]/60 hover:text-[#003527]"
                        }`}>
                        Bulk
                      </button>
                    </div>
                  </div>
                  <div className="p-5">
                    {addMode === "single" ? (
                      <div className="flex flex-col gap-4">
                        <ScanReceiptButton
                          onClick={() => { setBulkStart("receipt"); setAddMode("bulk") }}
                        />
                        <div className="flex items-center gap-3 text-xs text-[#003527]/40">
                          <span className="h-px flex-1 bg-[#003527]/10" />
                          or add one item
                          <span className="h-px flex-1 bg-[#003527]/10" />
                        </div>
                        <AddIngredient />
                      </div>
                    ) : (
                      <BulkAddIngredients key={bulkStart ?? "picker"} initialMode={bulkStart} />
                    )}
                  </div>
                </div>
              )}
              <PantryList />
              {sharedPantryOf && (
                <button
                  onClick={() => toggleMore(!showMore)}
                  className="self-center px-4 py-2.5 rounded-xl text-sm font-medium text-[#003527]/50 hover:text-[#003527] hover:bg-[#003527]/5 transition-colors">
                  {showMore ? "Back to the simple view" : "More: recipes and chat"}
                </button>
              )}
            </div>
          )}

          {/* Grocery */}
          {active === "grocery" && (
            <div>
              <GroceryList />
            </div>
          )}

          {/* Recipes */}
          {active === "recipes" && (
            <div className="flex flex-col gap-6">
              <RecipeGenerator />
              <SavedRecipes />
            </div>
          )}

          {/* Chat */}
          {active === "chat" && (
            <div
              className="max-w-2xl"
              style={{ height: "calc(100vh - 200px)" }}>
              <CookingConsultant alwaysOpen />
            </div>
          )}

          {/* Profile */}
          {active === "profile" && <ProfilePage />}
        </main>

        {/* ── Bottom nav (mobile) ─────────────────────────────────────── */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#003527]/10 z-30 flex">
          {navItems.map(({ id, label, icon: Icon }) => {
            const isActive = active === id
            const count = counts[id]
            return (
              <button
                key={id}
                onClick={() => setActive(id)}
                className="flex-1 flex flex-col items-center gap-1 py-3 transition-colors">
                <div className="relative">
                  <Icon
                    className={`w-5 h-5 transition-colors ${
                      isActive ? "text-[#003527]" : "text-[#003527]/35"
                    }`}
                  />
                  {count !== undefined && count > 0 && (
                    <span className="absolute -top-1 -right-1.5 w-3.5 h-3.5 bg-[#2b6954] rounded-full text-[8px] font-bold text-white flex items-center justify-center leading-none">
                      {count > 9 ? "9+" : count}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10px] font-semibold transition-colors ${
                    isActive ? "text-[#003527]" : "text-[#003527]/35"
                  }`}>
                  {label}
                </span>
              </button>
            )
          })}
        </nav>
      </div>

      {showBugReport && <BugReportModal onClose={() => setShowBugReport(false)} />}
    </div>
  )
}
