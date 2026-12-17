import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PantryItem } from "@/lib/types";

const pantryItem = (name: string, days = 5): PantryItem => ({
  id: name, name, category: "other", quantity: 1, opened: false,
  expiration_date: new Date(Date.now() + days * 86400000).toISOString(), location: "fridge",
});

const { pantry } = vi.hoisted(() => ({
  pantry: {
    items: [] as PantryItem[],
    groceryItems: [] as { id: string; name: string; category: string; quantity: number; bought: boolean }[],
    addGroceryItem: vi.fn(async () => {}),
    addItem: vi.fn(async () => undefined),
  },
}));
vi.mock("@/context/PantryContext", () => ({ usePantry: () => pantry }));
vi.mock("@/lib/shelfLife", async (orig) => ({
  ...(await orig<typeof import("@/lib/shelfLife")>()),
  fetchShelfLife: vi.fn(async () => ({ fridge_days: 10, category: "Produce" })),
}));

import { RecipeIngredients } from "@/components/RecipeIngredients";
import { ingredientName } from "@/lib/ingredientMatch";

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

  it("offers Add to list and Add to pantry for what you need", async () => {
    pantry.items = [pantryItem("Eggs")];
    pantry.groceryItems = [];
    pantry.addGroceryItem.mockClear();
    pantry.addItem.mockClear();
    render(<RecipeIngredients ingredients={recipe} />);
    fireEvent.click(screen.getByRole("button", { name: "Add Onion to grocery list" }));
    await waitFor(() => expect(pantry.addGroceryItem).toHaveBeenCalledWith(expect.objectContaining({ name: "Onion" })));
    fireEvent.click(screen.getByRole("button", { name: "I have Onion, add it to my pantry" }));
    await waitFor(() => expect(pantry.addItem).toHaveBeenCalledWith(expect.objectContaining({ name: "Onion", location: "fridge" })));
  });

  it("shows items already on the grocery list", () => {
    pantry.items = [];
    pantry.groceryItems = [{ id: "g", name: "Onions", category: "Other", quantity: 1, bought: false }];
    render(<RecipeIngredients ingredients={recipe} />);
    expect(screen.getByText("On grocery list")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Add Onion to grocery list" })).toBeNull();
  });
});

describe("ingredientName", () => {
  it("pulls a short name from a recipe line", () => {
    expect(ingredientName("2 large leeks, white and light green parts sliced")).toBe("Leeks");
    expect(ingredientName("1/2 cup heavy cream")).toBe("Heavy cream");
    expect(ingredientName("1 can (15 oz) butter beans, rinsed and drained")).toBe("Butter beans");
    expect(ingredientName("1 tablespoon freshly squeezed lemon juice")).toBe("Lemon juice");
    expect(ingredientName("Warm ciabatta rolls, for serving")).toBe("Ciabatta rolls");
  });
});
