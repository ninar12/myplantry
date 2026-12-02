import { describe, it, expect } from "vitest"
import { splitRecipeSections } from "@/lib/splitRecipeSections"

const TWO_RECIPES = `Here are two easy ideas using your chickpeas!

### 1. Crispy Air-Fryer Chickpeas
A crunchy snack with your Cajun seasoning.
* **How to make it:**
  1. Drain, rinse, and thoroughly dry 1 can of garbanzo beans.
  2. Toss with 1 tsp oil, salt, and your Cajun seasoning.
  3. Air fry at 390°F for 12–15 minutes, shaking the basket every 4 minutes.

---

### 2. Spanish-Style Braised Chickpeas with Leeks & Tomato
A cozy, stewy side dish using your leek and canned tomatoes.
* **How to make it:**
  1. Slice the leek and sauté it in 2 tbsp olive oil until soft.
  2. Stir in 1 can of tomatoes, the chickpeas and smoked paprika.
  3. Simmer for 15 minutes until thick, then season with salt.

Enjoy!`

const ONE_RECIPE = `## Garlic Butter Pasta

### Ingredients
- 200g spaghetti
- 3 cloves garlic, minced
- 2 tbsp butter

### Steps
1. Boil the pasta until al dente.
2. Melt butter and sauté the garlic.
3. Toss together and serve.`

describe("splitRecipeSections", () => {
  it("splits a reply with two recipes into one section each", () => {
    const sections = splitRecipeSections(TWO_RECIPES)
    const recipes = sections.filter((s) => s.isRecipe)
    expect(recipes).toHaveLength(2)
    expect(recipes[0].text).toMatch(/^### 1\. Crispy Air-Fryer Chickpeas/)
    expect(recipes[0].text).not.toMatch(/Spanish-Style/)
    expect(recipes[0].text).not.toMatch(/---\s*$/)
    expect(recipes[1].text).toMatch(/^### 2\. Spanish-Style/)
    expect(recipes[1].text).not.toMatch(/Crispy/)
    // Intro text is kept as its own, non-recipe section so nothing disappears.
    expect(sections[0]).toEqual({ text: "Here are two easy ideas using your chickpeas!", isRecipe: false })
    expect(sections.map((s) => s.text).join("\n")).toContain("Enjoy!")
  })

  it("splits on bold numbered titles too", () => {
    const reply = TWO_RECIPES.replace("### 1. Crispy Air-Fryer Chickpeas", "**1. Crispy Air-Fryer Chickpeas**").replace(
      "### 2. Spanish-Style Braised Chickpeas with Leeks & Tomato",
      "**2. Spanish-Style Braised Chickpeas with Leeks & Tomato**",
    )
    expect(splitRecipeSections(reply).filter((s) => s.isRecipe)).toHaveLength(2)
  })

  it("keeps a single recipe with Ingredients/Steps sub-headings whole", () => {
    expect(splitRecipeSections(ONE_RECIPE)).toEqual([{ text: ONE_RECIPE, isRecipe: true }])
  })

  it("keeps a single recipe whole even with same-level sub-headings", () => {
    const reply = ONE_RECIPE.replace(/^### /gm, "## ")
    expect(splitRecipeSections(reply)).toEqual([{ text: reply, isRecipe: true }])
  })

  it("returns non-recipe replies whole", () => {
    const reply = "## Storing leeks\nKeep them in the fridge.\n\n## Storing tomatoes\nKeep them on the counter."
    expect(splitRecipeSections(reply)).toEqual([{ text: reply, isRecipe: false }])
  })
})
