import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import "@testing-library/jest-dom"

const { mockAddSavedRecipe } = vi.hoisted(() => ({ mockAddSavedRecipe: vi.fn() }))

vi.mock("@/context/PantryContext", () => ({
  usePantry: () => ({ items: [], addSavedRecipe: mockAddSavedRecipe }),
}))

import CookingConsultant from "@/components/CookingConsultant"

const RECIPE_REPLY = `## Garlic Butter Pasta

**Ingredients**
- 200g spaghetti
- 3 cloves garlic, minced
- 2 tbsp butter

**Steps**
1. Boil the pasta until al dente.
2. Melt butter and sauté the garlic.
3. Toss together and serve.`

const SAVED = {
  id: "abc",
  title: "Garlic Butter Pasta",
  ingredients: ["200g spaghetti"],
  instructions: ["Boil"],
  created_at: "2026-12-02T00:00:00Z",
}

function mockFetch(importResponse: { status: number; body: unknown }) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url === "/api/chat/history") {
      return new Response(
        JSON.stringify({
          messages: [
            { role: "user", content: "Something with garlic?" },
            { role: "assistant", content: RECIPE_REPLY },
            { role: "assistant", content: "Happy cooking!" },
          ],
        }),
        { status: 200 },
      )
    }
    if (url === "/api/recipes/import") {
      return new Response(JSON.stringify(importResponse.body), { status: importResponse.status })
    }
    throw new Error(`unexpected fetch ${url}`)
  })
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

describe("CookingConsultant save recipe", () => {
  beforeEach(() => {
    mockAddSavedRecipe.mockReset()
    Element.prototype.scrollIntoView = vi.fn()
  })

  it("shows Save recipe only on recipe-like replies", async () => {
    mockFetch({ status: 200, body: { recipe: SAVED } })
    render(<CookingConsultant />)
    expect(await screen.findAllByRole("button", { name: /save recipe/i })).toHaveLength(1)
  })

  it("saves the reply and links to the recipe", async () => {
    const fetchMock = mockFetch({ status: 200, body: { recipe: SAVED } })
    render(<CookingConsultant />)
    fireEvent.click(await screen.findByRole("button", { name: /save recipe/i }))

    expect(await screen.findByText(/saved to your recipes/i)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /view recipe/i })).toHaveAttribute("href", "/dashboard/recipes/abc")
    expect(mockAddSavedRecipe).toHaveBeenCalledWith(SAVED)
    const importCall = fetchMock.mock.calls.find(([u]) => u === "/api/recipes/import")!
    expect(JSON.parse(importCall[1]!.body as string)).toEqual({ text: RECIPE_REPLY })
  })

  it("explains when the free plan limit is hit", async () => {
    mockFetch({ status: 403, body: { error: "limit_reached", limit: 5, plan: "free" } })
    render(<CookingConsultant />)
    fireEvent.click(await screen.findByRole("button", { name: /save recipe/i }))

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/saved recipe limit/i))
    expect(screen.getByRole("link", { name: /upgrade/i })).toHaveAttribute("href", "/upgrade")
    expect(mockAddSavedRecipe).not.toHaveBeenCalled()
  })
})
