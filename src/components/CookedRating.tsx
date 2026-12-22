"use client";

import { useState } from "react";
import { ChefHat, Loader2, Star } from "lucide-react";
import { CookedUpdate, SavedRecipe } from "@/lib/types";

const STARS = [1, 2, 3, 4, 5];

// "I cooked this" plus a star rating, which appears once the recipe has been cooked.
// onUpdate saves the change and says whether it worked.
export function CookedRating({
  recipe,
  onUpdate,
}: {
  recipe: SavedRecipe;
  onUpdate: (updates: CookedUpdate) => Promise<boolean>;
}) {
  const [saving, setSaving] = useState<"cooked" | "rating" | null>(null);
  const [failed, setFailed] = useState(false);
  // What to go back to if "I cooked this" was a mis-tap.
  const [undoTo, setUndoTo] = useState<CookedUpdate | null>(null);

  const count = recipe.cooked_count ?? 0;
  const rating = recipe.rating ?? null;

  const save = async (kind: "cooked" | "rating", updates: CookedUpdate) => {
    setSaving(kind);
    setFailed(false);
    const ok = await onUpdate(updates);
    setFailed(!ok);
    setSaving(null);
    return ok;
  };

  const markCooked = async () => {
    const before = { cooked_count: count, last_cooked_at: recipe.last_cooked_at ?? null };
    if (await save("cooked", { cooked_count: count + 1, last_cooked_at: new Date().toISOString() })) {
      setUndoTo(before);
    }
  };

  const undo = async () => {
    if (undoTo && (await save("cooked", undoTo))) setUndoTo(null);
  };

  return (
    <section aria-label="Cooked and rating" className="flex flex-col gap-4 rounded-2xl border border-foreground/10 bg-background p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div aria-live="polite">
          <p className="text-base font-semibold text-foreground">
            {count === 0 ? "Made this one?" : `Cooked ${count === 1 ? "once" : `${count} times`}`}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {count === 0 || !recipe.last_cooked_at
              ? "Mark it cooked, then rate it."
              : `Last on ${new Date(recipe.last_cooked_at).toLocaleDateString(undefined, { month: "long", day: "numeric" })}`}
            {undoTo && (
              <button
                type="button"
                onClick={undo}
                disabled={saving !== null}
                className="ml-2 px-2 py-1 font-semibold text-secondary underline rounded-lg disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-secondary/30"
              >
                Undo
              </button>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={markCooked}
          disabled={saving !== null}
          className="w-full sm:w-auto min-h-11 flex items-center justify-center gap-2 bg-primary text-primary-foreground text-sm font-semibold px-5 py-2.5 rounded-xl hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-secondary/30"
        >
          {saving === "cooked" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <ChefHat className="w-4 h-4" aria-hidden="true" />}
          {count === 0 ? "I cooked this" : "Cooked it again"}
        </button>
      </div>

      {count > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-foreground/10 pt-3">
          <p className="text-sm text-foreground">{rating ? "Your rating" : "How was it?"}</p>
          <div role="group" aria-label="Your rating" className="flex -ml-2 sm:ml-0">
            {STARS.map((n) => (
              <button
                key={n}
                type="button"
                // Tapping the current rating again clears it.
                onClick={() => save("rating", { rating: rating === n ? null : n })}
                disabled={saving !== null}
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                aria-pressed={rating === n}
                className="w-11 h-11 flex items-center justify-center rounded-xl hover:bg-muted/50 transition-colors focus:outline-none focus:ring-2 focus:ring-secondary/30"
              >
                <Star
                  className={`w-6 h-6 ${rating && n <= rating ? "fill-primary text-primary" : "text-foreground/30"}`}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {failed && <p role="alert" className="text-xs text-red-600">That didn&apos;t save. Please try again.</p>}
    </section>
  );
}
