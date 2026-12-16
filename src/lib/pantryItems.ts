import { supabase } from "@/lib/supabase"
import { PantryItem } from "@/lib/types"
import { shortName } from "@/lib/pantryOwner"

// Reads a pantry (pass the owner's id from getPantryOwnerId) straight from the database, soonest-expiring first.
// Used by GET /api/pantry and by the Kitchen AI chat, so the AI always sees the
// same list the Pantry page does, including items added on another device or by
// a scan since the page loaded.
export async function getPantryItems(ownerId: string): Promise<PantryItem[]> {
  const { data, error } = await supabase
    .from("pantry_items")
    .select("*, adder:users!pantry_items_added_by_fkey(name, email)")
    .eq("user_id", ownerId)
    .order("expiration_date", { ascending: true })

  if (error) throw new Error(error.message)

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    quantity: row.quantity,
    amount: row.amount ?? undefined,
    opened: row.opened,
    expiration_date: new Date(row.expiration_date).toISOString(),
    location: row.location,
    added_by_name: row.adder ? shortName(row.adder.name, row.adder.email) : undefined,
  }))
}

// One line per item for the Kitchen AI's system prompt.
export function formatPantryForPrompt(items: PantryItem[], now = Date.now()): string {
  if (items.length === 0) return "No items in pantry."
  return items
    .map((i) => {
      const daysLeft = Math.ceil(
        (new Date(i.expiration_date).getTime() - now) / (1000 * 60 * 60 * 24)
      )
      const details = [
        i.amount || (i.quantity > 1 ? `x${i.quantity}` : null),
        i.category,
        i.location,
        i.opened ? "opened" : null,
        daysLeft > 0 ? `${daysLeft} days left` : "expired",
      ].filter(Boolean)
      return `- ${i.name} (${details.join(", ")})`
    })
    .join("\n")
}
