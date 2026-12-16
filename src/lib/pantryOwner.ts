import { supabase } from "@/lib/supabase"

// A user either keeps their own pantry or has joined someone else's with an invite
// code. Pantry items always live under the owner's user_id, so every pantry read or
// write goes through this to find whose rows to use.
export async function getPantryOwnerId(userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("users")
    .select("pantry_owner_id")
    .eq("id", userId)
    .maybeSingle()
  // Fail loudly: silently falling back to the user's own (possibly empty) pantry
  // would make a shared pantry look wiped or send new items to the wrong place.
  if (error) throw new Error(error.message)
  return data?.pantry_owner_id ?? userId
}

// Short name for the "added by" tag: their name's first word, else the email's local part.
export function shortName(name: string | null | undefined, email: string | null | undefined): string {
  const first = name?.trim().split(/\s+/)[0]
  if (first) return first
  return email?.split("@")[0] ?? "Someone"
}
