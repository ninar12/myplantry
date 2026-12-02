"use client"

import { useState, useRef, useEffect } from "react"
import { Send, Loader2, ChefHat, User, Trash2, BookmarkPlus, Check } from "lucide-react"
import Link from "next/link"
import { usePantry } from "@/context/PantryContext"
import ReactMarkdown, { type Components } from "react-markdown"
import { splitRecipeSections } from "@/lib/splitRecipeSections"

interface Message {
  role: "user" | "assistant"
  content: string
}

type SaveState =
  | { status: "saving" }
  | { status: "saved"; recipeId: string }
  | { status: "error"; message: string; upgrade?: boolean }

// How long after a question we keep waiting for its reply to be saved server-side.
// The chat route can run for up to 60s, plus a little slack.
const PENDING_REPLY_WINDOW_MS = 90_000

const toMessages = (list: { role: string; content: string }[]): Message[] =>
  list.map((m) => ({ role: m.role as "user" | "assistant", content: m.content }))

const SUGGESTED_CHIPS = [
  "Recipe Adjustments",
  "Ingredient Substitutions",
  "Make my favorite recipe healthier",
  "Pantry Help",
  "Meal Planning",
]

export default function CookingConsultant({
  alwaysOpen = false,
}: {
  alwaysOpen?: boolean
}) {
  const { items, addSavedRecipe } = usePantry()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isTyping, setIsTyping] = useState(false)
  const [isLoadingHistory, setIsLoadingHistory] = useState(true)
  const [isClearing, setIsClearing] = useState(false)
  // Keyed by "<message index>:<recipe section index>". Messages are only ever appended
  // (or all cleared), so a key keeps pointing at the same recipe for the conversation.
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({})
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Polls history until the reply to `question` has been saved, then shows it. Returns
  // false if it doesn't arrive in time (e.g. the AI failed), so the caller can show an
  // error. Also checks right away whenever the app comes back to the foreground.
  const waitingRef = useRef(false)
  const waitForSavedReply = async (question: string): Promise<boolean> => {
    if (waitingRef.current) return false
    waitingRef.current = true
    setIsTyping(true)
    let wake: () => void = () => {}
    const onVisible = () => {
      if (document.visibilityState === "visible") wake()
    }
    document.addEventListener("visibilitychange", onVisible)
    try {
      const deadline = Date.now() + PENDING_REPLY_WINDOW_MS
      while (Date.now() < deadline) {
        try {
          const res = await fetch("/api/chat/history")
          if (res.ok) {
            const { messages: history } = await res.json()
            const list: { role: string; content: string }[] = history ?? []
            let q = -1
            for (let i = list.length - 1; i >= 0; i--) {
              if (list[i].role === "user" && list[i].content === question) { q = i; break }
            }
            if (q >= 0 && list.slice(q + 1).some((m) => m.role === "assistant")) {
              setMessages(toMessages(list))
              return true
            }
          }
        } catch {
          // still offline or suspended; try again shortly
        }
        await new Promise<void>((resolve) => {
          const t = setTimeout(resolve, 3000)
          wake = () => { clearTimeout(t); resolve() }
        })
      }
      return false
    } finally {
      document.removeEventListener("visibilitychange", onVisible)
      waitingRef.current = false
      setIsTyping(false)
    }
  }

  // Load persisted history on mount
  useEffect(() => {
    async function loadHistory() {
      try {
        const res = await fetch("/api/chat/history")
        if (res.ok) {
          const { messages: history } = await res.json()
          if (history?.length > 0) {
            setMessages(toMessages(history))
            // Came back (or reloaded) while a question was still being answered: the
            // server saves the question first and the reply when it's done, so show the
            // typing dots and pick the reply up when it lands.
            const last = history[history.length - 1]
            if (
              last?.role === "user" &&
              last.created_at &&
              Date.now() - new Date(last.created_at).getTime() < PENDING_REPLY_WINDOW_MS
            ) {
              void waitForSavedReply(last.content)
            }
          }
        }
      } catch {
        // silently fail — history just won't load
      } finally {
        setIsLoadingHistory(false)
      }
    }
    loadHistory()
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  useEffect(() => {
    if (!isLoadingHistory) inputRef.current?.focus()
  }, [isLoadingHistory])

  const sendMessage = async (content?: string) => {
    const text = (content ?? input).trim()
    if (!text || isTyping) return

    const userMessage: Message = { role: "user", content: text }
    const newMessages = [...messages, userMessage]
    setMessages(newMessages)
    setInput("")
    setIsTyping(true)

    try {
      let res: Response
      try {
        res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: newMessages, pantryItems: items }),
        })
      } catch {
        // On iPhone, leaving the app or locking the screen drops this request. The
        // server keeps working and saves the reply, so wait for it to show up in
        // history instead of reporting an error.
        if (await waitForSavedReply(text)) return
        throw new Error("chat request failed")
      }
      // Previously this skipped straight to res.json() regardless of status, so a
      // rate-limit (429) or AI-unavailable (503) response would either render an
      // undefined message bubble or only hit the catch block if the body happened
      // not to parse as JSON. Checking res.ok makes the friendly fallback reliable.
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error ?? "chat request failed")
      }
      const data = await res.json().catch(() => null)
      if (!data) {
        if (await waitForSavedReply(text)) return
        throw new Error("chat request failed")
      }
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply }])
    } catch (e) {
      const message =
        e instanceof Error && e.message && e.message !== "chat request failed"
          ? e.message
          : "Sorry, something went wrong. Please try again."
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: message,
        },
      ])
    } finally {
      setIsTyping(false)
    }
  }

  // Sends the reply text through the existing recipe importer, which has Gemini pull
  // out a clean title / ingredients / steps and stores it in saved_recipes — the same
  // place recipes from the generator and URL import land, so it shows up under Recipes.
  // A reply with several recipes is split first (splitRecipeSections), and each recipe
  // is sent on its own, so it becomes its own entry in Recipes.
  const saveRecipeFromReply = async (idx: string, content: string) => {
    const current = saveStates[idx]
    if (current?.status === "saving" || current?.status === "saved") return
    setSaveStates((prev) => ({ ...prev, [idx]: { status: "saving" } }))
    try {
      const res = await fetch("/api/recipes/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: content }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.recipe) {
        let message = "Couldn't save this one. Please try again."
        let upgrade = false
        if (data?.error === "limit_reached") {
          message = "You've reached the saved recipe limit on your plan."
          upgrade = true
        } else if (res.status === 422) {
          message = "I couldn't find a full recipe here."
        } else if (typeof data?.error === "string") {
          message = data.error
        }
        setSaveStates((prev) => ({ ...prev, [idx]: { status: "error", message, upgrade } }))
        return
      }
      addSavedRecipe(data.recipe)
      setSaveStates((prev) => ({ ...prev, [idx]: { status: "saved", recipeId: data.recipe.id } }))
    } catch {
      setSaveStates((prev) => ({
        ...prev,
        [idx]: { status: "error", message: "Network error. Please try again." },
      }))
    }
  }

  const clearHistory = async () => {
    if (!confirm("Clear your entire conversation history?")) return
    setIsClearing(true)
    try {
      await fetch("/api/chat/history", { method: "DELETE" })
      setMessages([])
      setSaveStates({})
    } catch {
      // silently fail
    } finally {
      setIsClearing(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  return (
    <div
      className={`rounded-2xl overflow-hidden flex flex-col ${alwaysOpen ? "h-full" : ""}`}
      style={{ background: "#ffffff", border: "1px solid #e4e2de" }}>

      {/* ── Header ── */}
      <div
        className="px-6 py-5 flex items-center gap-4"
        style={{ background: "linear-gradient(135deg, #003527 0%, #064e3b 100%)" }}>
        <div
          className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0"
          style={{ background: "rgba(255,255,255,0.15)" }}>
          <ChefHat className="w-5 h-5 text-white" />
        </div>
        <div>
          <p
            className="font-bold text-base text-white"
            style={{ fontFamily: "var(--font-plus-jakarta), sans-serif", letterSpacing: "-0.01em" }}>
            Kitchen AI
          </p>
          <p className="text-xs" style={{ color: "rgba(255,255,255,0.55)" }}>
            Ask YourPlantry
          </p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {messages.length > 0 && (
            <button
              onClick={clearHistory}
              disabled={isClearing}
              title="Clear history"
              className="p-1.5 rounded-lg transition-all hover:opacity-80"
              style={{ background: "rgba(255,255,255,0.1)" }}>
              {isClearing
                ? <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
                : <Trash2 className="w-3.5 h-3.5 text-white" />}
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse" />
            <span className="text-xs" style={{ color: "rgba(255,255,255,0.55)" }}>Online</span>
          </div>
        </div>
      </div>

      {/* ── Messages ── */}
      <div
        className={`flex flex-col gap-4 p-5 overflow-y-auto ${alwaysOpen ? "flex-1" : "max-h-80"}`}>

        {isLoadingHistory ? (
          <div className="flex items-center justify-center py-10 gap-2" style={{ color: "#9ca39f" }}>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">Loading history...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center py-6 gap-5">
            <div className="text-center">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-3"
                style={{ background: "#f5f3ef" }}>
                <ChefHat className="w-7 h-7" style={{ color: "#2b6954" }} />
              </div>
              <p
                className="font-bold text-lg mb-1"
                style={{ fontFamily: "var(--font-plus-jakarta), sans-serif", color: "#003527", letterSpacing: "-0.01em" }}>
                Hey Chef!
              </p>
              <p className="text-sm" style={{ color: "#707974" }}>
                Ready to transform your larder today?
              </p>
            </div>

            <div className="flex flex-wrap gap-2 justify-center">
              {SUGGESTED_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => sendMessage(chip)}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold transition-all hover:opacity-80"
                  style={{ background: "#f5f3ef", border: "1px solid #e4e2de", color: "#404944" }}
                  onMouseEnter={(e) => {
                    ;(e.currentTarget as HTMLButtonElement).style.background = "#cce6d9"
                    ;(e.currentTarget as HTMLButtonElement).style.borderColor = "#2b6954"
                    ;(e.currentTarget as HTMLButtonElement).style.color = "#003527"
                  }}
                  onMouseLeave={(e) => {
                    ;(e.currentTarget as HTMLButtonElement).style.background = "#f5f3ef"
                    ;(e.currentTarget as HTMLButtonElement).style.borderColor = "#e4e2de"
                    ;(e.currentTarget as HTMLButtonElement).style.color = "#404944"
                  }}>
                  {chip}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 self-end"
                style={{ background: msg.role === "assistant" ? "#cce6d9" : "#003527" }}>
                {msg.role === "assistant"
                  ? <ChefHat className="w-3.5 h-3.5" style={{ color: "#003527" }} />
                  : <User className="w-3.5 h-3.5 text-white" />}
              </div>
              <div
                className="max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed"
                style={
                  msg.role === "user"
                    ? { background: "linear-gradient(135deg, #003527 0%, #064e3b 100%)", color: "#ffffff", borderBottomRightRadius: "4px" }
                    : { background: "#f5f3ef", color: "#1b1c1a", borderBottomLeftRadius: "4px" }
                }>
                {msg.role === "user" ? msg.content : (
                  splitRecipeSections(msg.content).map((section, sIdx, sections) => {
                    const key = `${idx}:${sIdx}`
                    const multiple = sections.filter((x) => x.isRecipe).length > 1
                    return (
                      <div key={sIdx} className={sIdx > 0 ? "mt-3" : undefined}>
                        <ReactMarkdown components={MARKDOWN_COMPONENTS}>{section.text}</ReactMarkdown>
                        {section.isRecipe && (
                          <SaveRecipeAction
                            state={saveStates[key]}
                            multiple={multiple}
                            onSave={() => saveRecipeFromReply(key, section.text)}
                          />
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          ))
        )}

        {isTyping && (
          <div className="flex gap-3">
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: "#cce6d9" }}>
              <ChefHat className="w-3.5 h-3.5" style={{ color: "#003527" }} />
            </div>
            <div
              className="rounded-2xl px-4 py-3 flex items-center gap-1.5"
              style={{ background: "#f5f3ef", borderBottomLeftRadius: "4px" }}>
              <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: "#2b6954", animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: "#2b6954", animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: "#2b6954", animationDelay: "300ms" }} />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── Input ── */}
      <div
        className="flex gap-2 px-5 pb-5 pt-2"
        style={{ borderTop: "1px solid #f5f3ef" }}>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask me anything about cooking..."
          disabled={isTyping || isLoadingHistory}
          className="flex-1 px-4 py-2.5 rounded-xl text-sm outline-none transition-all disabled:opacity-60"
          style={{ background: "#f5f3ef", border: "1px solid #bfc9c3", color: "#1b1c1a" }}
          onFocus={(e) => (e.target.style.borderColor = "#2b6954")}
          onBlur={(e) => (e.target.style.borderColor = "#bfc9c3")}
        />
        <button
          onClick={() => sendMessage()}
          disabled={!input.trim() || isTyping || isLoadingHistory}
          className="p-2.5 rounded-xl transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ background: "linear-gradient(135deg, #003527 0%, #064e3b 100%)", color: "#ffffff" }}>
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

const MARKDOWN_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="list-disc pl-4 mb-2 space-y-0.5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-4 mb-2 space-y-0.5">{children}</ol>,
  li: ({ children }) => <li className="leading-snug">{children}</li>,
  h1: ({ children }) => <p className="font-bold text-base mb-1" style={{ color: "#003527" }}>{children}</p>,
  h2: ({ children }) => <p className="font-bold text-base mb-1" style={{ color: "#003527" }}>{children}</p>,
  h3: ({ children }) => <p className="font-semibold mb-1" style={{ color: "#003527" }}>{children}</p>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  code: ({ children }) => (
    <code className="font-mono text-xs px-1.5 py-0.5 rounded" style={{ background: "#e8e4de" }}>{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="font-mono text-xs p-3 rounded-xl overflow-x-auto mb-2" style={{ background: "#e8e4de" }}>{children}</pre>
  ),
}

function SaveRecipeAction({
  state,
  onSave,
  multiple = false,
}: {
  state?: SaveState
  onSave: () => void
  multiple?: boolean
}) {
  if (state?.status === "saved") {
    return (
      <div className="mt-3 pt-3 flex flex-wrap items-center gap-2 border-t border-foreground/10">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary">
          <Check className="w-4 h-4" aria-hidden="true" />
          Saved to your recipes
        </span>
        <Link
          href={`/dashboard/recipes/${state.recipeId}`}
          className="text-xs font-semibold underline underline-offset-2 text-foreground hover:text-secondary focus:outline-none focus:ring-2 focus:ring-secondary/30 rounded">
          View recipe
        </Link>
      </div>
    )
  }

  const saving = state?.status === "saving"
  return (
    <div className="mt-3 pt-3 flex flex-col items-start gap-1.5 border-t border-foreground/10">
      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:brightness-105 active:scale-[0.98] transition-all focus:outline-none focus:ring-2 focus:ring-secondary/30 disabled:opacity-70 disabled:cursor-wait">
        {saving ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            Saving recipe…
          </>
        ) : (
          <>
            <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
            {state?.status === "error" ? "Try saving again" : multiple ? "Save this recipe" : "Save recipe"}
          </>
        )}
      </button>
      {state?.status === "error" && (
        <p className="text-xs text-red-600" role="alert">
          {state.message}{" "}
          {state.upgrade && (
            <Link href="/upgrade" className="font-semibold underline underline-offset-2">
              Upgrade
            </Link>
          )}
        </p>
      )}
    </div>
  )
}
