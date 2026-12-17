import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

type G = { id: string; name: string; category: string; quantity: number; bought: boolean };
const { pantry } = vi.hoisted(() => ({
  pantry: {
    groceryItems: [] as G[],
    addGroceryItem: vi.fn(async () => {}),
    removeGroceryItem: vi.fn(),
    markGroceryBought: vi.fn(async () => {}),
    setGroceryBought: vi.fn(),
    checkPantryDuplicate: vi.fn(() => null),
  },
}));
vi.mock("@/context/PantryContext", () => ({ usePantry: () => pantry }));
vi.mock("next/image", () => ({ default: () => null }));

import GroceryList from "@/components/GroceryList";

const item = (name: string, bought = false): G => ({ id: name, name, category: "Produce", quantity: 1, bought });

describe("GroceryList auto-add to pantry", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("moves a checked item straight to the pantry when auto-add is on (default)", async () => {
    pantry.groceryItems = [item("apples")];
    render(<GroceryList />);
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByLabelText("Mark apples as bought"));
    await waitFor(() => expect(pantry.markGroceryBought).toHaveBeenCalledWith("apples"));
    expect(pantry.setGroceryBought).not.toHaveBeenCalled();
  });

  it("only checks the item off when auto-add is off, and remembers the choice", () => {
    pantry.groceryItems = [item("apples")];
    const { unmount } = render(<GroceryList />);
    fireEvent.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByLabelText("Mark apples as bought"));
    expect(pantry.setGroceryBought).toHaveBeenCalledWith("apples", true);
    expect(pantry.markGroceryBought).not.toHaveBeenCalled();
    unmount();
    render(<GroceryList />);
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
  });

  it("adds checked items to the pantry one at a time or all at once", async () => {
    localStorage.setItem("plantry-grocery-auto-add", "0");
    pantry.groceryItems = [item("apples", true), item("milk", true), item("bread")];
    render(<GroceryList />);
    fireEvent.click(screen.getAllByLabelText("Add apples to pantry")[0]);
    await waitFor(() => expect(pantry.markGroceryBought).toHaveBeenCalledWith("apples"));
    fireEvent.click(screen.getAllByText("Add all to pantry")[0]);
    await waitFor(() => expect(pantry.markGroceryBought).toHaveBeenCalledWith("milk"));
    expect(pantry.markGroceryBought).not.toHaveBeenCalledWith("bread");
    fireEvent.click(screen.getAllByLabelText("Uncheck milk")[0]);
    expect(pantry.setGroceryBought).toHaveBeenCalledWith("milk", false);
  });
});
