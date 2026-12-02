// Decides whether a Kitchen AI chat reply is worth offering a "Save recipe" button on.
// Deliberately loose: a false positive just means the save attempt comes back with
// "no recipe found", while a false negative hides the button on a real recipe.
// A reply counts as recipe-like when it's reasonably long and has at least one list
// (ingredients or steps), plus some cooking vocabulary.
const LIST_LINE = /^\s*(?:[-*•]|\d+[.)])\s+\S/m
const COOKING_WORDS =
  /\b(ingredients?|instructions?|steps?|directions|method|cups?|tbsp|tsp|tablespoons?|teaspoons?|grams?|oz|bake|boil|simmer|saut[eé]|fry|roast|whisk|stir|mix|chop|dice|preheat|serves?|servings?)\b/i

export function looksLikeRecipe(content: string): boolean {
  if (!content || content.length < 150) return false
  return LIST_LINE.test(content) && COOKING_WORDS.test(content)
}
