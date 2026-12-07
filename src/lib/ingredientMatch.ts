import { PantryItem } from "@/lib/types"

// Live "do I have this?" check for recipe ingredients against the current pantry.
// Recipe ingredients are free text ("2 cloves garlic, minced") and pantry items are
// short names ("Garlic"), so this compares the meaningful words of each.

export type IngredientStatus = "have" | "expired" | "missing" | "staple"

// Things almost nobody tracks in a pantry app. They're shown as neither have nor
// missing, and left out of the match percentage.
const STAPLES = new Set(["water", "ice", "salt", "pepper", "black pepper", "salt pepper", "kosher salt", "sea salt"])

const FILLER = new Set([
  // amounts and units
  "cup", "tbsp", "tbs", "tsp", "tablespoon", "teaspoon", "oz", "ounce", "lb", "lbs", "pound",
  "g", "gram", "kg", "ml", "l", "liter", "litre", "quart", "pint", "pinch", "dash", "clove",
  "can", "jar", "package", "pkg", "packet", "bag", "box", "slice", "piece", "bunch", "handful",
  "stick", "sprig", "head", "fillet", "x",
  // prep and size words
  "large", "small", "medium", "big", "fresh", "freshly", "chopped", "diced", "minced", "sliced",
  "ground", "grated", "shredded", "crushed", "cubed", "peeled", "trimmed", "rinsed", "drained",
  "cooked", "uncooked", "raw", "frozen", "thawed", "dried", "softened", "melted", "beaten",
  "finely", "roughly", "thinly", "thickly", "lightly", "boneless", "skinless", "whole", "halved",
  "quartered", "room", "temperature", "warm", "cold", "hot", "ripe", "leftover",
  // connecting words
  "of", "to", "taste", "a", "an", "the", "and", "or", "for", "optional", "about", "plus",
  "more", "few", "some", "serving", "garnish", "divided", "into", "in", "at", "with",
])

function singular(word: string): string {
  if (word.length <= 3) return word
  if (word.endsWith("ies")) return word.slice(0, -3) + "y"
  if (word.endsWith("oes")) return word.slice(0, -2)
  if (/(ches|shes|xes|sses)$/.test(word)) return word.slice(0, -2)
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1)
  return word
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
}

function meaningfulWords(text: string): string[] {
  return words(text).filter((w) => !FILLER.has(w))
}

// The part of an ingredient line that names the food: "chicken breast, diced" -> "chicken breast".
function ingredientCore(ingredient: string): string[] {
  return meaningfulWords(ingredient.split(",")[0])
}

function matches(ingredient: string, item: PantryItem): boolean {
  const core = ingredientCore(ingredient)
  const name = meaningfulWords(item.name)
  if (core.length === 0 || name.length === 0) return false
  const coreSet = new Set(core)
  const nameSet = new Set(name)
  // "Olive oil" in the pantry covers "2 tbsp olive oil"; "Large free-range eggs" covers "2 eggs".
  return name.every((w) => coreSet.has(w)) || core.every((w) => nameSet.has(w))
}

export function isExpired(item: PantryItem, now = Date.now()): boolean {
  return new Date(item.expiration_date).getTime() < now
}

export function ingredientStatus(ingredient: string, items: PantryItem[], now = Date.now()): IngredientStatus {
  const core = ingredientCore(ingredient).join(" ")
  if (STAPLES.has(core)) return "staple"
  const found = items.filter((item) => matches(ingredient, item))
  if (found.length === 0) return "missing"
  return found.some((item) => !isExpired(item, now)) ? "have" : "expired"
}

export interface PantryMatch {
  statuses: IngredientStatus[]
  have: number
  // Ingredients that count toward the match (everything but staples).
  counted: number
  percentage: number
}

export function pantryMatch(ingredients: string[], items: PantryItem[], now = Date.now()): PantryMatch {
  const statuses = ingredients.map((ing) => ingredientStatus(ing, items, now))
  const have = statuses.filter((s) => s === "have").length
  const counted = statuses.filter((s) => s !== "staple").length
  return { statuses, have, counted, percentage: counted > 0 ? Math.round((have / counted) * 100) : 0 }
}
