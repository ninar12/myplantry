import { describe, it, expect } from "vitest"
import { looksLikeRecipe } from "@/lib/looksLikeRecipe"

describe("looksLikeRecipe", () => {
  it("accepts a markdown recipe reply", () => {
    const reply = `## Garlic Butter Pasta

**Ingredients**
- 200g spaghetti
- 3 cloves garlic, minced
- 2 tbsp butter

**Steps**
1. Boil the pasta until al dente.
2. Melt butter and sauté the garlic.
3. Toss together and serve.`
    expect(looksLikeRecipe(reply)).toBe(true)
  })

  it("rejects short conversational replies", () => {
    expect(looksLikeRecipe("Sure! Want me to suggest something with your eggs?")).toBe(false)
  })

  it("rejects long replies without any list", () => {
    const reply =
      "Eggs usually keep for about three to five weeks in the fridge if they stay in their carton. " +
      "If you're unsure, the float test is a quick way to check: fresh eggs sink and lie flat in water."
    expect(looksLikeRecipe(reply)).toBe(false)
  })

  it("rejects lists that have nothing to do with cooking", () => {
    const reply = `Here are some tips for organizing your pantry shelves nicely:
- Group similar things together on the same shelf
- Put the oldest items at the front so they get used
- Label clear containers so everything is easy to find`
    expect(looksLikeRecipe(reply)).toBe(false)
  })
})
