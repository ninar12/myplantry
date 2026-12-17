// One fixed list of pantry categories. Items were saved with whatever name the
// AI helper of the day picked ("produce", "Produce", "Grains & Bread", "grains",
// "Canned Goods", "Canned & Jarred"…), which split one shelf into several
// sections. Everything is mapped onto this list for display, and new items are
// saved with these names.

export type PantryCategory = {
  name: string;
  emoji: string;
  /** Tint for the category's icon circle. */
  tint: string;
};

export const PANTRY_CATEGORIES: PantryCategory[] = [
  { name: "Produce",                 emoji: "🥦", tint: "bg-green-100" },
  { name: "Dairy & Eggs",            emoji: "🧀", tint: "bg-violet-100" },
  { name: "Meat & Seafood",          emoji: "🥩", tint: "bg-red-100" },
  { name: "Grains & Bread",          emoji: "🍞", tint: "bg-yellow-100" },
  { name: "Canned & Pantry Staples", emoji: "🥫", tint: "bg-orange-100" },
  { name: "Sauces & Condiments",     emoji: "🧴", tint: "bg-amber-100" },
  { name: "Snacks & Drinks",         emoji: "🍿", tint: "bg-pink-100" },
  { name: "Frozen",                  emoji: "🧊", tint: "bg-sky-100" },
  { name: "Other",                   emoji: "🛒", tint: "bg-muted" },
];

export const CATEGORY_NAMES = PANTRY_CATEGORIES.map((c) => c.name);

// Checked in order; first keyword found in the lowercased raw name wins.
const KEYWORDS: [string, string[]][] = [
  ["Produce",                 ["produce", "fruit", "vegetable", "veggie", "herb"]],
  ["Dairy & Eggs",            ["dairy", "egg", "cheese", "milk"]],
  ["Meat & Seafood",          ["meat", "seafood", "fish", "poultry", "protein"]],
  ["Grains & Bread",          ["grain", "bread", "bakery", "pasta", "rice", "cereal"]],
  ["Sauces & Condiments",     ["condiment", "sauce", "dressing", "spread"]],
  ["Canned & Pantry Staples", ["canned", "jarred", "pantry", "staple", "baking", "spice", "oil"]],
  ["Snacks & Drinks",         ["snack", "beverage", "drink", "sweet", "candy"]],
  ["Frozen",                  ["frozen", "freezer"]],
];

export function normalizeCategory(raw: string | null | undefined): string {
  const lower = (raw ?? "").trim().toLowerCase();
  if (!lower) return "Other";
  const exact = CATEGORY_NAMES.find((n) => n.toLowerCase() === lower);
  if (exact) return exact;
  for (const [name, words] of KEYWORDS) {
    if (words.some((w) => lower.includes(w))) return name;
  }
  return "Other";
}

export function getCategory(name: string): PantryCategory {
  return PANTRY_CATEGORIES.find((c) => c.name === name) ?? PANTRY_CATEGORIES[PANTRY_CATEGORIES.length - 1];
}

/** For AI prompts: the allowed names, pipe-separated. */
export const CATEGORY_PROMPT_LIST = CATEGORY_NAMES.join(" | ");
