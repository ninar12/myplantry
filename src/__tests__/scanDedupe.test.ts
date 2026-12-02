import { describe, it, expect } from "vitest"
import { splitScannedItems } from "@/lib/scanDedupe"

describe("splitScannedItems", () => {
  it("skips items already in the pantry and repeats within the scan", () => {
    const scanned = [{ name: "Milk" }, { name: "Bananas" }, { name: "milk " }, { name: "Greek Yogurt" }]
    const { fresh, duplicates } = splitScannedItems(scanned, ["2% Milk", "Yogurt"])
    expect(fresh.map((i) => i.name)).toEqual(["Bananas"])
    expect(duplicates.map((i) => i.name)).toEqual(["Milk", "Greek Yogurt"])
  })

  it("adds everything to an empty pantry", () => {
    const { fresh, duplicates } = splitScannedItems([{ name: "Eggs" }, { name: "Bread" }], [])
    expect(fresh).toHaveLength(2)
    expect(duplicates).toHaveLength(0)
  })
})
