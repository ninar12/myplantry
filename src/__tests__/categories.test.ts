import { describe, it, expect } from "vitest";
import { normalizeCategory, CATEGORY_NAMES } from "@/lib/categories";

describe("normalizeCategory", () => {
  it.each([
    ["produce", "Produce"], ["Produce", "Produce"],
    ["dairy", "Dairy & Eggs"], ["Dairy", "Dairy & Eggs"],
    ["meat", "Meat & Seafood"], ["seafood", "Meat & Seafood"], ["Meat & Seafood", "Meat & Seafood"],
    ["grains", "Grains & Bread"], ["Grains & Bread", "Grains & Bread"], ["Bakery", "Grains & Bread"],
    ["Canned Goods", "Canned & Pantry Staples"], ["Canned & Jarred", "Canned & Pantry Staples"], ["Pantry Staples", "Canned & Pantry Staples"],
    ["condiments", "Sauces & Condiments"], ["Condiments", "Sauces & Condiments"],
    ["beverages", "Snacks & Drinks"], ["snacks", "Snacks & Drinks"],
    ["frozen", "Frozen"], ["Freezer", "Frozen"],
    ["other", "Other"], ["Other", "Other"], ["", "Other"], ["something odd", "Other"],
  ])("%s → %s", (raw, expected) => {
    expect(normalizeCategory(raw)).toBe(expected);
  });

  it("keeps every name on the fixed list as is", () => {
    for (const name of CATEGORY_NAMES) expect(normalizeCategory(name)).toBe(name);
  });

  it("handles null and undefined", () => {
    expect(normalizeCategory(null)).toBe("Other");
    expect(normalizeCategory(undefined)).toBe("Other");
  });
});
