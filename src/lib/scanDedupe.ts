// Same matching rule the pantry UI uses for "already in pantry" (checkPantryDuplicate):
// case-insensitive, and either name containing the other counts as a match.
export function matchesExisting(name: string, existingNames: string[]): boolean {
  const n = name.trim().toLowerCase()
  return existingNames.some((e) => {
    const x = e.toLowerCase()
    return x.includes(n) || n.includes(x)
  })
}

// Splits scanned items into ones to add and ones already in the pantry, dropping
// repeats of the same name within the scan itself.
export function splitScannedItems<T extends { name: string }>(
  scanned: T[],
  existingNames: string[],
): { fresh: T[]; duplicates: T[] } {
  const fresh: T[] = []
  const duplicates: T[] = []
  const seen = new Set<string>()
  for (const item of scanned) {
    const key = item.name.trim().toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    if (matchesExisting(item.name, existingNames)) duplicates.push(item)
    else fresh.push(item)
  }
  return { fresh, duplicates }
}
