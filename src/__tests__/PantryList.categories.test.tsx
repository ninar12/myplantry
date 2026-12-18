import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import PantryList from "@/components/PantryList";
import { PantryProvider } from "@/context/PantryContext";

const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
const items = [
  { id: "1", name: "Chicken", category: "Other", quantity: 1, opened: false, expiration_date: inDays(60), location: "freezer" },
  { id: "2", name: "Reynolds Aluminum Foil", category: "other", quantity: 1, opened: false, expiration_date: inDays(300), location: "pantry" },
  { id: "3", name: "Light Brown Sugar", category: "other", quantity: 1, opened: false, expiration_date: inDays(300), location: "pantry" },
];

afterEach(() => vi.unstubAllGlobals());

describe("PantryList categories", () => {
  it("files freezer items under Frozen and sorts vague items by name", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(url === "/api/pantry" ? { items } : url === "/api/recipes" ? { recipes: [] } : { items: [] }),
    })));
    render(<PantryProvider><PantryList /></PantryProvider>);
    await waitFor(() => screen.getByText("Chicken"));

    const sectionOf = (name: string) => screen.getByText(name).closest("section")?.querySelector("h3")?.textContent;
    expect(sectionOf("Chicken")).toBe("Frozen");
    expect(sectionOf("Reynolds Aluminum Foil")).toBe("Household");
    expect(sectionOf("Light Brown Sugar")).toBe("Baking & Spices");
    expect(screen.queryByRole("heading", { name: "Other" })).toBeNull();
  });
});
