import { SavedRecipe } from "@/lib/types"

// A saved_recipes row as the API returns it. The cooked columns fall back to
// "never cooked" so the app still works before their migration is applied.
export function toSavedRecipe(row: {
  id: string
  title: string
  ingredients: string[]
  instructions: string[]
  match_percentage?: number | null
  cooked_count?: number | null
  last_cooked_at?: string | null
  rating?: number | null
  created_at: string
}): SavedRecipe {
  return {
    id: row.id,
    title: row.title,
    ingredients: row.ingredients,
    instructions: row.instructions,
    match_percentage: row.match_percentage ?? undefined,
    cooked_count: row.cooked_count ?? 0,
    last_cooked_at: row.last_cooked_at ?? null,
    rating: row.rating ?? null,
    created_at: row.created_at,
  }
}
