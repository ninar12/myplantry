import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

type G = { id: string; name: string; category: string; quantity: number; bought: boolean };
const { pantry } = vi.hoisted(() => ({
  pantry: {
    groceryItems: [] as G[],
    addGroceryItem: vi.fn(async () => {}),
    removeGroceryItem: vi.fn(),
    markGroceryBought: vi.fn(async () => {}),
    setGroceryBought: vi.fn(),
    updateGroceryItem: vi.fn(async () => {}),
    checkPantryDuplicate: vi.fn(() => null),
  },
}));
vi.mock("@/context/PantryContext", () => ({ usePantry: () => pantry }));
vi.mock("next/image", () => ({ default: () => null }));

import GroceryList from "@/components/GroceryList";

describe("GroceryList editing", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("edits name, quantity and category of an item on the list", () => {
    pantry.groceryItems = [{ id: "1", name: "apples", category: "Produce", quantity: 1, bought: false }];
    render(<GroceryList />);
    fireEvent.click(screen.getAllByLabelText("Edit apples")[0]);
    fireEvent.change(screen.getByLabelText("Item name"), { target: { value: "  green apples " } });
    fireEvent.click(screen.getByLabelText("More"));
    fireEvent.click(screen.getByLabelText("More"));
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Other" } });
    fireEvent.click(screen.getByText("Save"));
    expect(pantry.updateGroceryItem).toHaveBeenCalledWith("1", { name: "green apples", category: "Other", quantity: 3 });
    expect(screen.queryByLabelText("Item name")).toBeNull();
  });

  it("cancels with Escape and won't save an empty name", () => {
    pantry.groceryItems = [{ id: "1", name: "milk", category: "Dairy", quantity: 2, bought: false }];
    render(<GroceryList />);
    expect(screen.getAllByText("×2").length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByLabelText("Edit milk details")[0]);
    fireEvent.change(screen.getByLabelText("Item name"), { target: { value: "  " } });
    expect((screen.getByText("Save").closest("button") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByLabelText("Item name"), { key: "Escape" });
    expect(screen.queryByLabelText("Item name")).toBeNull();
    expect(pantry.updateGroceryItem).not.toHaveBeenCalled();
  });

  it("edits items already in the cart", () => {
    localStorage.setItem("plantry-grocery-auto-add", "0");
    pantry.groceryItems = [{ id: "1", name: "bread", category: "Grains", quantity: 1, bought: true }];
    render(<GroceryList />);
    fireEvent.click(screen.getAllByLabelText("Edit bread")[0]);
    fireEvent.click(screen.getAllByLabelText("More")[0]);
    fireEvent.click(screen.getAllByText("Save")[0]);
    expect(pantry.updateGroceryItem).toHaveBeenCalledWith("1", { name: "bread", category: "Grains", quantity: 2 });
  });
});
