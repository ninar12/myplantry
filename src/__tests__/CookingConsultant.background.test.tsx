import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import "@testing-library/jest-dom"

vi.mock("@/context/PantryContext", () => ({
  usePantry: () => ({ items: [] }),
}))

import CookingConsultant from "@/components/CookingConsultant"

describe("CookingConsultant when the app is left mid-reply", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
  })

  it("picks up the reply the server saved after the request was dropped", async () => {
    let historyCalls = 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/chat") throw new TypeError("Load failed")
        if (url === "/api/chat/history") {
          historyCalls++
          const messages =
            historyCalls === 1
              ? []
              : [
                  { role: "user", content: "What can I make?", created_at: new Date().toISOString() },
                  { role: "assistant", content: "Try a frittata!", created_at: new Date().toISOString() },
                ]
          return new Response(JSON.stringify({ messages }), { status: 200 })
        }
        throw new Error(`unexpected fetch ${url}`)
      }),
    )

    render(<CookingConsultant />)
    const input = await screen.findByPlaceholderText(/ask me anything/i)
    await screen.findByText(/hey chef/i)
    fireEvent.change(input, { target: { value: "What can I make?" } })
    fireEvent.keyDown(input, { key: "Enter" })

    expect(await screen.findByText("Try a frittata!")).toBeInTheDocument()
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument()
  })

  it("keeps waiting for a reply after reopening mid-answer", async () => {
    let historyCalls = 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/chat/history") {
          historyCalls++
          const q = { role: "user", content: "Soup ideas?", created_at: new Date().toISOString() }
          const messages =
            historyCalls === 1 ? [q] : [q, { role: "assistant", content: "Minestrone.", created_at: new Date().toISOString() }]
          return new Response(JSON.stringify({ messages }), { status: 200 })
        }
        throw new Error(`unexpected fetch ${url}`)
      }),
    )

    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      render(<CookingConsultant />)
      expect(await screen.findByText("Soup ideas?")).toBeInTheDocument()
      await vi.advanceTimersByTimeAsync(3500)
      expect(await screen.findByText("Minestrone.")).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
