import { describe, it, expect } from "vitest"
import { parseRecipeText } from "@/lib/parseRecipeText"

describe("parseRecipeText", () => {
  it("reads a recipe with Ingredients / Steps headings", () => {
    const text = `## Garlic Butter Pasta

### Ingredients
- 200g spaghetti
- 3 cloves garlic, minced
- 2 tbsp butter

### Steps
1. Boil the pasta until al dente.
2. Melt butter and sauté the garlic.
3. Toss together and serve.`
    expect(parseRecipeText(text)).toEqual({
      title: "Garlic Butter Pasta",
      ingredients: ["200g spaghetti", "3 cloves garlic, minced", "2 tbsp butter"],
      instructions: ["Boil the pasta until al dente.", "Melt butter and sauté the garlic.", "Toss together and serve."],
    })
  })

  it("reads a numbered recipe section with bold labels and nested lists", () => {
    const text = `### 2. Spanish-Style Braised Chickpeas
A cozy, stewy side dish.
* **Ingredients:**
  * 1 leek, sliced
  * 1 can chickpeas
* **How to make it:**
  1. Sauté the leek in **2 tbsp** olive oil.
  2. Stir in the chickpeas and simmer for 15 minutes.
* **Tip:** Great with crusty bread.`
    expect(parseRecipeText(text)).toEqual({
      title: "Spanish-Style Braised Chickpeas",
      ingredients: ["1 leek, sliced", "1 can chickpeas"],
      instructions: ["Sauté the leek in 2 tbsp olive oil.", "Stir in the chickpeas and simmer for 15 minutes."],
    })
  })

  it("prefers a real heading over an intro line as the title", () => {
    const text = `Sure, here's one you can make tonight

**Lemon Rice**

Ingredients:
- 1 cup rice
- 1 lemon

Instructions:
1. Cook the rice.
2. Stir in lemon juice and zest.`
    expect(parseRecipeText(text)?.title).toBe("Lemon Rice")
  })

  it("returns null when there's no ingredients list, so Gemini can infer one", () => {
    const text = `### 1. Crispy Air-Fryer Chickpeas
A crunchy snack with your Cajun seasoning.
* **How to make it:**
  1. Drain, rinse, and dry 1 can of garbanzo beans.
  2. Toss with 1 tsp oil, salt, and your Cajun seasoning.
  3. Air fry at 390°F for 12–15 minutes.`
    expect(parseRecipeText(text)).toBeNull()
  })

  it("returns null for plain advice", () => {
    expect(parseRecipeText("Store basil stems in a glass of water at room temperature.")).toBeNull()
  })
})
