import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { CookedRating } from "@/components/CookedRating";
import { CookedUpdate, SavedRecipe } from "@/lib/types";

const base: SavedRecipe = {
  id: "r1", title: "Sliders", ingredients: [], instructions: [], created_at: "2026-12-18T00:00:00.000Z",
  cooked_count: 0, last_cooked_at: null, rating: null,
};

function Harness({ initial = base, onSave, ok = true }: { initial?: SavedRecipe; onSave?: (u: CookedUpdate) => void; ok?: boolean }) {
  const [recipe, setRecipe] = useState(initial);
  return (
    <CookedRating
      recipe={recipe}
      onUpdate={async (u) => { onSave?.(u); if (ok) setRecipe((r) => ({ ...r, ...u })); return ok; }}
    />
  );
}

describe("CookedRating", () => {
  it("asks for a rating only after the recipe is cooked", async () => {
    render(<Harness />);
    expect(screen.queryByRole("group", { name: "Your rating" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I cooked this" }));
    expect(await screen.findByText("Cooked once")).toBeDefined();
    expect(screen.getByRole("group", { name: "Your rating" })).toBeDefined();
  });

  it("undo puts back the earlier count and date", async () => {
    const onSave = vi.fn();
    render(<Harness initial={{ ...base, cooked_count: 2, last_cooked_at: "2026-12-01T12:00:00.000Z" }} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Cooked it again" }));
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Cooked 2 times")).toBeDefined();
    expect(onSave).toHaveBeenLastCalledWith({ cooked_count: 2, last_cooked_at: "2026-12-01T12:00:00.000Z" });
  });

  it("sets a rating, and clears it when the same star is tapped again", async () => {
    const onSave = vi.fn();
    render(<Harness initial={{ ...base, cooked_count: 1 }} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(await screen.findByText("Your rating")).toBeDefined();
    expect(screen.getByRole("button", { name: "4 stars" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(await screen.findByText("How was it?")).toBeDefined();
    expect(onSave.mock.calls).toEqual([[{ rating: 4 }], [{ rating: null }]]);
  });

  it("says so when it didn't save", async () => {
    render(<Harness ok={false} />);
    fireEvent.click(screen.getByRole("button", { name: "I cooked this" }));
    expect((await screen.findByRole("alert")).textContent).toContain("didn't save");
    expect(screen.getByText("Made this one?")).toBeDefined();
  });
});
