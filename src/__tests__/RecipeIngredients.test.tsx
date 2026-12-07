import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { PantryItem } from "@/lib/types";

const pantryItem = (name: string, days = 5): PantryItem => ({
  id: name, name, category: "other", quantity: 1, opened: false,
  expiration_date: new Date(Date.now() + days * 86400000).toISOString(), location: "fridge",
});

const { pantry } = vi.hoisted(() => ({ pantry: { items: [] as PantryItem[] } }));
vi.mock("@/context/PantryContext", () => ({ usePantry: () => ({ items: pantry.items }) }));

import { RecipeIngredients } from "@/components/RecipeIngredients";

const recipe = ["2 eggs", "1 cup spinach", "1 onion, diced", "Salt to taste"];
const statusOf = (text: string) => screen.getByText(text).closest("li")!.getAttribute("data-status");

describe("RecipeIngredients", () => {
  it("marks each ingredient have / expired / missing against the pantry", () => {
    pantry.items = [pantryItem("Eggs"), pantryItem("Spinach", -1)];
    render(<RecipeIngredients ingredients={recipe} />);
    expect(statusOf("2 eggs")).toBe("have");
    expect(statusOf("1 cup spinach")).toBe("expired");
    expect(statusOf("1 onion, diced")).toBe("missing");
    expect(statusOf("Salt to taste")).toBe("staple");
    expect(screen.getByText("1 of 3")).toBeDefined();
    expect(screen.getAllByText("(Not in your pantry)")).toHaveLength(1);
  });

  it("updates when an item is added to the pantry", () => {
    pantry.items = [pantryItem("Eggs")];
    const { rerender } = render(<RecipeIngredients ingredients={recipe} />);
    expect(statusOf("1 onion, diced")).toBe("missing");
    pantry.items = [pantryItem("Eggs"), pantryItem("Red onion")];
    rerender(<RecipeIngredients ingredients={recipe} />);
    expect(statusOf("1 onion, diced")).toBe("have");
    expect(screen.getByText("2 of 3")).toBeDefined();
  });
});
