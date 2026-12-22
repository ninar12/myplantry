import { describe, it, expect } from "vitest";
import { normalizeCategory, CATEGORY_NAMES, storageFor } from "@/lib/categories";

describe("normalizeCategory — old AI category names", () => {
  it.each([
    ["produce", "Produce"], ["Produce", "Produce"],
    ["dairy", "Dairy & Eggs"], ["Dairy", "Dairy & Eggs"],
    ["meat", "Meat, Fish & Tofu"], ["seafood", "Meat, Fish & Tofu"], ["Meat & Seafood", "Meat, Fish & Tofu"],
    ["grains", "Grains & Bread"], ["Grains & Bread", "Grains & Bread"], ["Bakery", "Grains & Bread"],
    ["Canned Goods", "Canned & Jarred"], ["Canned & Jarred", "Canned & Jarred"],
    ["Pantry Staples", "Baking & Spices"],
    ["condiments", "Sauces & Oils"], ["Condiments", "Sauces & Oils"],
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

describe("normalizeCategory — sorting by item name", () => {
  // Real items that were stuck in "Other" (Dec 2026).
  it.each([
    ["Chicken", "Other", "Meat, Fish & Tofu"],
    ["frozen dumplins", "Other", "Frozen"],
    ["Morton Coarse Kosher Salt", "other", "Baking & Spices"],
    ["Sriracha", "Other", "Sauces & Oils"],
    ["Fancy Sprinkles Deluxe Rainbow", "other", "Baking & Spices"],
    ["Ghirardelli Semi-Sweet Chocolate Premium Baking Chips", "other", "Baking & Spices"],
    ["Lemon Ricotta Baking Mix", "other", "Baking & Spices"],
    ["Organic Brown Sugar", "other", "Baking & Spices"],
    ["Simple Truth Organic Powdered Sugar", "other", "Baking & Spices"],
    ["Reynolds Aluminum Foil", "other", "Household"],
    ["Glad Cling 'N Seal Plastic Food Wrap", "other", "Household"],
    ["Parchment paper", "Other", "Household"],
    ["sesame oil", "Other", "Sauces & Oils"],
    ["Kroger 100% Pure Pumpkin", "other", "Canned & Jarred"],
    ["Mutti Crushed Tomatoes", "other", "Canned & Jarred"],
    ["Flour", "Other", "Baking & Spices"],
    ["Gochujang", "Other", "Sauces & Oils"],
    ["silken tofu", "Other", "Meat, Fish & Tofu"],
    ["soba", "Other", "Grains & Bread"],
  ])("%s (saved as %s) → %s", (name, raw, expected) => {
    expect(normalizeCategory(raw, name)).toBe(expected);
  });

  it.each([
    ["Better Than Bouillon Roasted Chicken Base", "condiments", "Sauces & Oils"],
    ["Boar's Head Maple Glazed Honey Coat Turkey Breast", "meat", "Meat, Fish & Tofu"],
    ["Kerrygold Salted Butter", "dairy", "Dairy & Eggs"],
    ["Honeycrisp Apples", "produce", "Produce"],
    ["Spice Islands Ground Chipotle Chile", "condiments", "Baking & Spices"],
    ["Soy Sauce", "Canned & Jarred", "Sauces & Oils"],
    ["Castelvetrano Olives", "condiments", "Canned & Jarred"],
    ["Pork Gyoza", "frozen", "Frozen"],
    ["Cajun", "Pantry Staples", "Baking & Spices"],
    ["maple syrup", "Pantry Staples", "Sauces & Oils"],
  ])("%s (saved as %s) → %s", (name, raw, expected) => {
    expect(normalizeCategory(raw, name)).toBe(expected);
  });

  it("keeps a category picked from the list, even if the name suggests another", () => {
    expect(normalizeCategory("Snacks & Drinks", "Chocolate Chips")).toBe("Snacks & Drinks");
    expect(normalizeCategory("Produce", "White beans")).toBe("Produce");
  });
});

describe("storageFor", () => {
  it("puts anything that says frozen in the freezer", () => {
    expect(storageFor("Frozen Peas", "fridge")).toBe("freezer");
    expect(storageFor("frozen dumplins", "pantry")).toBe("freezer");
    expect(storageFor("Trader Joe's FROZEN mango", "fridge", "produce")).toBe("freezer");
  });
  it("uses a category that works out to Frozen", () => {
    expect(storageFor("Pork Gyoza", "fridge", "frozen")).toBe("freezer");
    expect(storageFor("Vanilla ice cream", "fridge", "dairy")).toBe("freezer");
  });
  it("keeps the chosen place otherwise", () => {
    expect(storageFor("Chicken", "fridge", "meat")).toBe("fridge");
    expect(storageFor("Defrosted shrimp", "fridge")).toBe("fridge");
    expect(storageFor("Rice", "pantry")).toBe("pantry");
  });
});
