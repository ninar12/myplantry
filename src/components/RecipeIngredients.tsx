"use client";

import { CheckCircle2, AlertTriangle, Circle, Minus } from "lucide-react";
import { usePantry } from "@/context/PantryContext";
import { pantryMatch, IngredientStatus } from "@/lib/ingredientMatch";

const STATUS: Record<IngredientStatus, { label: string; pill: string; Icon: typeof CheckCircle2; icon: string }> = {
  have: { label: "In your pantry", pill: "bg-secondary/10 text-foreground", Icon: CheckCircle2, icon: "text-secondary" },
  expired: { label: "In your pantry but expired", pill: "bg-amber-50 text-amber-800 border border-amber-200", Icon: AlertTriangle, icon: "text-amber-600" },
  missing: { label: "Not in your pantry", pill: "bg-card text-foreground/60 border border-dashed border-border", Icon: Circle, icon: "text-foreground/40" },
  staple: { label: "Kitchen staple", pill: "bg-muted/60 text-foreground/70", Icon: Minus, icon: "text-foreground/40" },
};

// Recipe ingredients marked against the pantry as it is right now, so the marks
// change as soon as items are added, scanned, used up or removed.
export function RecipeIngredients({ ingredients }: { ingredients: string[] }) {
  const { items } = usePantry();
  const { statuses, have, counted } = pantryMatch(ingredients, items);
  const missing = statuses.filter((s) => s === "missing").length;
  const expired = statuses.filter((s) => s === "expired").length;

  return (
    <div>
      {counted > 0 && (
        <p className="text-xs text-muted-foreground mb-3" aria-live="polite">
          You have <span className="font-semibold text-foreground">{have} of {counted}</span>
          {missing > 0 && <> · {missing} missing</>}
          {expired > 0 && <> · {expired} expired</>}
        </p>
      )}
      <ul className="flex flex-wrap gap-2">
        {ingredients.map((ing, idx) => {
          const s = STATUS[statuses[idx]];
          return (
            <li
              key={idx}
              title={s.label}
              data-status={statuses[idx]}
              className={`rounded-full px-3 py-1.5 text-sm flex items-center gap-1.5 ${s.pill}`}
            >
              <s.Icon className={`w-3.5 h-3.5 flex-shrink-0 ${s.icon}`} aria-hidden="true" />
              <span>{ing}</span>
              <span className="sr-only">({s.label})</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Live "N% match" for a recipe card or header.
export function useLiveMatch(ingredients: string[]): number | null {
  const { items } = usePantry();
  const { counted, percentage } = pantryMatch(ingredients, items);
  return counted > 0 ? percentage : null;
}
