// One fixed list of pantry categories. Items were saved with whatever name the
// AI helper of the day picked ("produce", "Produce", "Grains & Bread", "grains",
// "Canned Goods", "other"…), which split one shelf into several sections and
// dumped plenty of real food into "Other". Everything is mapped onto this list
// for display, using the item's name when the saved category is vague, and new
// items are saved with these names.

export type PantryCategory = {
  name: string;
  emoji: string;
  /** Tint for the category's icon circle. */
  tint: string;
};

export const PANTRY_CATEGORIES: PantryCategory[] = [
  { name: "Produce",           emoji: "🥦", tint: "bg-green-100" },
  { name: "Dairy & Eggs",      emoji: "🧀", tint: "bg-violet-100" },
  { name: "Meat, Fish & Tofu", emoji: "🥩", tint: "bg-red-100" },
  { name: "Grains & Bread",    emoji: "🍞", tint: "bg-yellow-100" },
  { name: "Canned & Jarred",   emoji: "🥫", tint: "bg-orange-100" },
  { name: "Baking & Spices",   emoji: "🧁", tint: "bg-rose-100" },
  { name: "Sauces & Oils",     emoji: "🧴", tint: "bg-amber-100" },
  { name: "Snacks & Drinks",   emoji: "🍿", tint: "bg-pink-100" },
  { name: "Frozen",            emoji: "🧊", tint: "bg-sky-100" },
  { name: "Household",         emoji: "🧻", tint: "bg-slate-100" },
  { name: "Other",             emoji: "🛒", tint: "bg-muted" },
];

export const CATEGORY_NAMES = PANTRY_CATEGORIES.map((c) => c.name);

/** Whole-word match that also accepts a plural ("tomato" → "tomatoes", "chip" → "chips"). */
export function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}(e?s)?\\b`).test(text);
}

// Item-name rules, checked in order before the saved category. They only list
// names that clearly belong somewhere, so an item the AI already filed well
// (cheese under dairy, apples under produce) keeps its category.
const NAME_RULES: [string, string[]][] = [
  ["Household", [
    "foil", "aluminum foil", "plastic wrap", "food wrap", "cling", "parchment", "wax paper",
    "paper towel", "napkin", "trash bag", "garbage bag", "ziploc", "zip bag", "sandwich bag",
    "sponge", "dish soap", "detergent", "dishwasher pod",
  ]],
  ["Frozen", ["frozen", "ice cream", "gyoza", "dumpling", "dumplin", "popsicle"]],
  // Named after a meat or fish but not one: catch these before the meat rule.
  ["Sauces & Oils", ["bouillon", "chicken base", "beef base", "fish sauce", "oyster sauce", "soy sauce", "hot sauce"]],
  ["Canned & Jarred", ["broth", "stock", "canned"]],
  ["Meat, Fish & Tofu", [
    "chicken", "beef", "pork", "turkey", "bacon", "sausage", "ham", "steak", "lamb",
    "salmon", "tuna", "shrimp", "prawn", "fish", "cod", "tilapia", "tofu", "tempeh",
  ]],
  ["Sauces & Oils", [
    "sauce", "sriracha", "gochujang", "ketchup", "mustard", "mayo", "mayonnaise", "vinegar",
    "oil", "dressing", "salsa", "pesto", "miso", "curry paste", "syrup", "honey", "jam", "jelly",
    "spread", "peanut butter", "almond butter", "granola butter", "tahini", "hummus",
  ]],
  ["Baking & Spices", [
    "sugar", "flour", "baking mix", "baking soda", "baking powder", "baking chip", "chocolate chip",
    "sprinkle", "cocoa", "vanilla", "yeast", "cornstarch", "extract", "frosting", "cake mix",
    "salt", "black pepper", "peppercorn", "spice", "seasoning", "cinnamon", "cumin", "paprika",
    "cajun", "oregano", "thyme", "turmeric", "nutmeg", "chili powder", "chile", "chipotle",
    "garlic powder", "onion powder", "bay leaf", "bay leave",
  ]],
  ["Canned & Jarred", [
    "crushed tomato", "diced tomato", "whole tomato", "tomato paste", "passata", "tomato puree",
    "pumpkin", "bean", "chickpea", "lentil", "olive", "pickle", "artichoke", "pepperoncini", "roasted red pepper", "roasted red bell pepper",
    "coconut milk",
  ]],
  ["Grains & Bread", [
    "rice", "pasta", "noodle", "soba", "udon", "ramen", "spaghetti", "penne", "gnocchi",
    "bread", "roll", "bagel", "tortilla", "oatmeal", "rolled oat", "cereal", "quinoa", "couscous",
  ]],
];

// Saved (AI) category names → the fixed list. "pantry staples" and "other" are
// vague, so the item name is tried first for those (see normalizeCategory).
const RAW_RULES: [string, string[]][] = [
  ["Produce",           ["produce", "fruit", "vegetable", "veggie", "herb"]],
  ["Dairy & Eggs",      ["dairy", "egg", "cheese", "milk"]],
  ["Meat, Fish & Tofu", ["meat", "seafood", "fish", "poultry", "protein", "tofu"]],
  ["Grains & Bread",    ["grain", "bread", "bakery", "pasta", "rice", "cereal"]],
  ["Sauces & Oils",     ["condiment", "sauce", "dressing", "spread", "oil"]],
  ["Baking & Spices",   ["baking", "spice", "pantry", "staple"]],
  ["Canned & Jarred",   ["canned", "jarred", "can"]],
  ["Snacks & Drinks",   ["snack", "beverage", "drink", "sweet", "candy"]],
  ["Frozen",            ["frozen", "freezer"]],
  ["Household",         ["household", "supplies", "cleaning"]],
];

function fromName(name: string): string | null {
  const lower = name.toLowerCase();
  for (const [category, words] of NAME_RULES) {
    if (words.some((w) => hasWord(lower, w))) return category;
  }
  return null;
}

function fromRaw(raw: string): string | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  const exact = CATEGORY_NAMES.find((n) => n.toLowerCase() === lower);
  if (exact) return exact;
  for (const [category, words] of RAW_RULES) {
    if (words.some((w) => lower.includes(w))) return category;
  }
  return null;
}

// Saved names that may come from the old AI wording rather than from a person
// picking them, so the item name is checked first. Every other name on the
// fixed list is kept as saved, so a category chosen in Edit always sticks.
const VAGUE = new Set(["", "other", "canned & jarred"]);

/**
 * Map a saved category (and, when known, the item's name) onto the fixed list.
 * A category already on the list is kept. Otherwise a name that clearly says
 * what the item is wins ("Reynolds Aluminum Foil", "Light Brown Sugar",
 * "Chicken"), then the old AI wording is translated ("condiments", "grains").
 */
export function normalizeCategory(raw: string | null | undefined, name?: string | null): string {
  const lower = (raw ?? "").trim().toLowerCase();
  const exact = CATEGORY_NAMES.find((n) => n.toLowerCase() === lower);
  if (exact && !VAGUE.has(lower)) return exact;
  const byName = name ? fromName(name) : null;
  if (byName) return byName;
  return fromRaw(raw ?? "") ?? "Other";
}

export function getCategory(name: string): PantryCategory {
  return PANTRY_CATEGORIES.find((c) => c.name === name) ?? PANTRY_CATEGORIES[PANTRY_CATEGORIES.length - 1];
}

/** For AI prompts: the allowed names, pipe-separated. */
export const CATEGORY_PROMPT_LIST = CATEGORY_NAMES.join(" | ");

type StorageLocation = "fridge" | "pantry" | "freezer";

/**
 * Where a new item should be kept. Anything that says it's frozen ("Frozen
 * Peas", or a category that works out to Frozen, like gyoza or ice cream)
 * goes in the freezer; otherwise the chosen location is kept.
 */
export function storageFor(name: string, location: StorageLocation, rawCategory?: string | null): StorageLocation {
  if (hasWord(name.toLowerCase(), "frozen")) return "freezer";
  if (rawCategory !== undefined && normalizeCategory(rawCategory, name) === "Frozen") return "freezer";
  return location;
}
