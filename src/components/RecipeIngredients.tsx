"use client";

import { useState } from "react";
import { Check, CheckCircle2, Minus, Plus, ShoppingCart, Loader2 } from "lucide-react";
import { usePantry } from "@/context/PantryContext";
import { pantryMatch, IngredientStatus, ingredientName, matchesName } from "@/lib/ingredientMatch";
import { fetchShelfLife, pickShelfLifeDays, StorageLocation } from "@/lib/shelfLife";

const LABEL: Record<IngredientStatus, string> = {
  have: "In your pantry",
  expired: "In your pantry but expired",
  missing: "Not in your pantry",
  staple: "Kitchen staple",
};

type Busy = Record<number, "list" | "pantry" | undefined>;

// Recipe ingredients marked against the pantry as it is right now, so the marks
// change as soon as items are added, scanned, used up or removed.
// What you have stays as quiet pills; what you still need gets its own list with
// "Add to list" and "Add to pantry" buttons.
export function RecipeIngredients({ ingredients }: { ingredients: string[] }) {
  const { items, groceryItems, addGroceryItem, addItem } = usePantry();
  const { statuses, have, counted } = pantryMatch(ingredients, items);
  const [busy, setBusy] = useState<Busy>({});

  const haveIdx = ingredients.map((_, i) => i).filter((i) => statuses[i] === "have" || statuses[i] === "staple");
  const needIdx = ingredients.map((_, i) => i).filter((i) => statuses[i] === "missing" || statuses[i] === "expired");

  const onList = (ing: string) =>
    (groceryItems ?? []).some((g) => !g.bought && matchesName(ing, g.name));
  const notOnList = needIdx.filter((i) => !onList(ingredients[i]));

  const run = async (i: number, kind: "list" | "pantry", fn: () => Promise<unknown>) => {
    setBusy((b) => ({ ...b, [i]: kind }));
    try {
      await fn();
    } finally {
      setBusy((b) => ({ ...b, [i]: undefined }));
    }
  };

  const toList = (i: number) =>
    run(i, "list", () => addGroceryItem({ name: ingredientName(ingredients[i]), category: "Other", quantity: 1, bought: false }));

  const toPantry = (i: number) =>
    run(i, "pantry", async () => {
      const name = ingredientName(ingredients[i]);
      const data = await fetchShelfLife(name);
      const location: StorageLocation =
        data?.fridge_days != null ? "fridge" : data?.pantry_days != null ? "pantry" : "fridge";
      const days = data ? pickShelfLifeDays(data, location, false) : 7;
      await addItem({
        name,
        category: data?.category ?? "Other",
        quantity: 1,
        opened: false,
        expiration_date: new Date(Date.now() + days * 86400000).toISOString(),
        location,
      });
    });

  const allToList = async () => {
    for (const i of notOnList) await toList(i);
  };

  return (
    <div className="flex flex-col gap-4">
      {counted > 0 && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          You have <span className="font-semibold text-foreground">{have} of {counted}</span>
          {needIdx.length > 0 && <> · {needIdx.length} to get</>}
        </p>
      )}

      {needIdx.length > 0 && (
        <section aria-label="Ingredients you need">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs font-semibold text-foreground">Need to get</p>
            {notOnList.length > 1 && (
              <button
                type="button"
                onClick={allToList}
                className="text-xs font-medium text-secondary hover:underline flex items-center gap-1 px-1 py-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-secondary/30"
              >
                <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
                Add all to grocery list
              </button>
            )}
          </div>
          <ul className="flex flex-col gap-2">
            {needIdx.map((i) => {
              const ing = ingredients[i];
              const status = statuses[i];
              const listed = onList(ing);
              return (
                <li
                  key={i}
                  data-status={status}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-card border border-foreground/10 rounded-xl"
                >
                  <div className="text-sm text-foreground min-w-0">
                    <span>{ing}</span>
                    {status === "expired" && (
                      <span className="ml-2 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                        yours expired
                      </span>
                    )}
                    <span className="sr-only">({LABEL[status]})</span>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    {listed ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-secondary px-3 py-2">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" /> On grocery list
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toList(i)}
                        disabled={!!busy[i]}
                        aria-label={`Add ${ingredientName(ing)} to grocery list`}
                        className="flex items-center gap-1.5 text-xs font-semibold bg-primary text-primary-foreground px-3 py-2 rounded-xl hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-secondary/30"
                      >
                        {busy[i] === "list" ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />}
                        Add to list
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toPantry(i)}
                      disabled={!!busy[i]}
                      aria-label={`I have ${ingredientName(ing)}, add it to my pantry`}
                      className="flex items-center gap-1.5 text-xs font-medium text-foreground/70 border border-border bg-card px-3 py-2 rounded-xl hover:bg-muted/50 hover:text-foreground transition-colors disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-secondary/30"
                    >
                      {busy[i] === "pantry" ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                      Add to pantry
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {haveIdx.length > 0 && (
        <section aria-label="Ingredients you have">
          {needIdx.length > 0 && <p className="text-xs font-semibold text-foreground mb-2">You have</p>}
          <ul className="flex flex-wrap gap-1.5 sm:gap-2">
            {haveIdx.map((i) => {
              const staple = statuses[i] === "staple";
              const Icon = staple ? Minus : CheckCircle2;
              return (
                <li
                  key={i}
                  title={LABEL[statuses[i]]}
                  data-status={statuses[i]}
                  className={`rounded-full px-3 py-1.5 text-sm flex items-center gap-1.5 ${staple ? "bg-muted/60 text-foreground/70" : "bg-secondary/10 text-foreground"}`}
                >
                  <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${staple ? "text-foreground/40" : "text-secondary"}`} aria-hidden="true" />
                  <span>{ingredients[i]}</span>
                  <span className="sr-only">({LABEL[statuses[i]]})</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

// Live "N% match" for a recipe card or header.
export function useLiveMatch(ingredients: string[]): number | null {
  const { items } = usePantry();
  const { counted, percentage } = pantryMatch(ingredients, items);
  return counted > 0 ? percentage : null;
}
