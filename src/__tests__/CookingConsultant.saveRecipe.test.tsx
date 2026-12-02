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

const TWO_RECIPE_REPLY = `Two ideas for your chickpeas:

### 1. Crispy Air-Fryer Chickpeas
* **How to make it:**
  1. Drain, rinse, and dry 1 can of chickpeas.
  2. Toss with 1 tsp oil, salt, and Cajun seasoning.
  3. Air fry at 390°F for 12–15 minutes, shaking the basket.

---

### 2. Spanish-Style Braised Chickpeas
* **How to make it:**
  1. Slice the leek and sauté in 2 tbsp olive oil until soft.
  2. Stir in 1 can of tomatoes and the chickpeas.
  3. Simmer for 15 minutes, then season with salt.`

function mockFetch(importResponse: { status: number; body: unknown }, reply = RECIPE_REPLY) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url === "/api/chat/history") {
      return new Response(
        JSON.stringify({
          messages: [
            { role: "user", content: "Something with garlic?" },
            { role: "assistant", content: reply },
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

  it("gives each recipe in a multi-recipe reply its own save", async () => {
    const fetchMock = mockFetch({ status: 200, body: { recipe: SAVED } }, TWO_RECIPE_REPLY)
    render(<CookingConsultant />)
    const buttons = await screen.findAllByRole("button", { name: /save this recipe/i })
    expect(buttons).toHaveLength(2)

    fireEvent.click(buttons[1])
    expect(await screen.findByText(/saved to your recipes/i)).toBeInTheDocument()
    // Only the second recipe is sent, and the first one can still be saved separately.
    const importCalls = fetchMock.mock.calls.filter(([u]) => u === "/api/recipes/import")
    expect(importCalls).toHaveLength(1)
    const sent = JSON.parse(importCalls[0][1]!.body as string).text as string
    expect(sent).toMatch(/^### 2\. Spanish-Style Braised Chickpeas/)
    expect(sent).not.toMatch(/Crispy/)
    expect(screen.getAllByRole("button", { name: /save this recipe/i })).toHaveLength(1)
  })
})
