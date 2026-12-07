import { describe, it, expect } from "vitest";
import { ingredientStatus, pantryMatch } from "@/lib/ingredientMatch";
import { PantryItem } from "@/lib/types";

const inDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();
const item = (name: string, days = 5): PantryItem => ({
  id: name, name, category: "other", quantity: 1, opened: false, expiration_date: inDays(days), location: "fridge",
});

describe("ingredientStatus", () => {
  const pantry = [item("Garlic"), item("Large Eggs"), item("Olive Oil"), item("Chicken Breasts"), item("Milk"), item("Tomatoes")];

  it.each([
    ["3 cloves garlic, minced", "have"],
    ["2 eggs", "have"],
    ["2 tbsp olive oil", "have"],
    ["1 lb boneless skinless chicken breast, cubed", "have"],
    ["1 cup milk", "have"],
    ["2 ripe tomatoes, diced", "have"],
    ["1 cup buttermilk", "missing"],
    ["1 onion", "missing"],
    ["Salt and pepper to taste", "staple"],
    ["1 cup water", "staple"],
  ])("%s -> %s", (ing, expected) => {
    expect(ingredientStatus(ing, pantry)).toBe(expected);
  });

  it("flags an ingredient whose only pantry match has expired", () => {
    expect(ingredientStatus("1 cup spinach", [item("Spinach", -2)])).toBe("expired");
    expect(ingredientStatus("1 cup spinach", [item("Spinach", -2), item("Baby spinach", 3)])).toBe("have");
  });
});

describe("pantryMatch", () => {
  it("counts have vs. needed, leaving staples out, and follows pantry changes", () => {
    const recipe = ["2 eggs", "1 cup milk", "pinch of salt", "1 onion"];
    const before = pantryMatch(recipe, [item("Eggs")]);
    expect(before).toMatchObject({ have: 1, counted: 3, percentage: 33 });
    const after = pantryMatch(recipe, [item("Eggs"), item("Milk"), item("Yellow onion")]);
    expect(after).toMatchObject({ have: 3, counted: 3, percentage: 100 });
  });
});
