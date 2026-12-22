"use client";

import { useState } from "react";
import { Camera, ReceiptText, PencilLine, ChevronLeft, ChevronRight, Loader2, Sparkles, Refrigerator, Package, Snowflake } from "lucide-react";
import { usePantry } from "@/context/PantryContext";
import PhotoUploadStub from "@/components/PhotoUploadStub";
import { fetchShelfLife, pickShelfLifeDays, StorageLocation } from "@/lib/shelfLife";
import { storageFor } from "@/lib/categories";

type BulkMode = "image" | "receipt" | "manual";

// Receipt scanning is the fastest way to stock up, so it gets its own featured button
// (also used as a shortcut from the Single tab) instead of sitting in the plain list.
const OPTIONS = [
  {
    id: "image" as BulkMode,
    icon: Camera,
    label: "Scan Items",
    description: "Photo of your fridge or pantry shelf",
  },
  {
    id: "manual" as BulkMode,
    icon: PencilLine,
    label: "Manual List",
    description: "Type multiple ingredients at once",
  },
];

export function ScanReceiptButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-4 p-4 rounded-2xl bg-primary text-primary-foreground text-left shadow-sm hover:bg-secondary active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary/40 focus-visible:ring-offset-2 transition-all group"
    >
      <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0">
        <ReceiptText className="w-6 h-6" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-base leading-tight">Scan a receipt</p>
        <p className="text-primary-foreground/75 text-xs mt-1">
          Snap your grocery receipt and we&apos;ll add every item
        </p>
      </div>
      <ChevronRight className="w-5 h-5 flex-shrink-0 opacity-70 group-hover:translate-x-0.5 transition-transform" />
    </button>
  );
}

export default function BulkAddIngredients({
  initialMode = null,
}: {
  initialMode?: BulkMode | null;
}) {
  const { addItem } = usePantry();
  const [mode, setMode] = useState<BulkMode | null>(initialMode);
  const [text, setText] = useState("");
  const [location, setLocation] = useState<StorageLocation>("fridge");
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const names = text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!names.length) return;

    setIsLoading(true);
    setDone([]);
    setFailed([]);

    const added: string[] = [];
    const errored: string[] = [];

    for (const name of names) {
      try {
        // A failed lookup (rate-limited, network error, etc.) still lets us add
        // the item — we just fall back to defaults instead of the unverified
        // (all-undefined) fields a failure response would otherwise produce.
        const data = await fetchShelfLife(name);
        const itemLocation = storageFor(name, location, data?.category);
        const days = data ? pickShelfLifeDays(data, itemLocation, false) : 7;
        await addItem({
          name,
          category: data?.category ?? "Other",
          quantity: 1,
          opened: false,
          expiration_date: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
          location: itemLocation,
        });
        added.push(name);
      } catch {
        errored.push(name);
      }
    }

    setDone(added);
    setFailed(errored);
    setText("");
    setIsLoading(false);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Back button when a mode is selected */}
      {mode && (
        <button
          onClick={() => { setMode(null); setDone([]); setFailed([]); }}
          className="flex items-center gap-1 text-sm text-[#003527]/50 hover:text-[#003527] transition-colors w-fit"
        >
          <ChevronLeft className="w-4 h-4" />
          Back
        </button>
      )}

      {/* Option picker */}
      {!mode && (
        <div className="flex flex-col gap-2">
          <ScanReceiptButton onClick={() => setMode("receipt")} />
          {OPTIONS.map(({ id, icon: Icon, label, description }) => (
            <button
              key={id}
              onClick={() => setMode(id)}
              className="flex items-center gap-4 p-4 rounded-xl border border-[#003527]/10 hover:border-[#2b6954]/40 hover:bg-[#2b6954]/5 transition-all text-left group"
            >
              <div className="w-10 h-10 rounded-xl bg-[#2b6954]/10 flex items-center justify-center flex-shrink-0 group-hover:bg-[#2b6954]/20 transition-colors">
                <Icon className="w-5 h-5 text-[#2b6954]" />
              </div>
              <div>
                <p className="font-semibold text-[#003527] text-sm">{label}</p>
                <p className="text-[#003527]/50 text-xs mt-0.5">{description}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Scan modes */}
      {mode === "image" && <PhotoUploadStub scanType="fridge" />}
      {mode === "receipt" && <PhotoUploadStub scanType="receipt" />}

      {/* Manual list */}
      {mode === "manual" && (
        <form onSubmit={handleManualSubmit} className="flex flex-col gap-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"One ingredient per line:\nMilk\nEggs\nCheddar cheese\nSpinach"}
            rows={6}
            disabled={isLoading}
            className="w-full px-4 py-3 rounded-xl border border-[#003527]/20 bg-[#f5f3ef] outline-none focus:ring-2 focus:ring-[#2b6954] focus:border-transparent transition-all placeholder:text-gray-400 text-[#003527] text-sm resize-none disabled:opacity-60"
          />
          <p className="text-xs text-[#003527]/40 -mt-1">
            AI will auto-detect category and expiry for each item.
          </p>
          <div className="flex items-center gap-0.5 rounded-full border border-[#003527]/15 p-0.5 w-fit">
            {([
              ["fridge", Refrigerator, "Fridge"],
              ["pantry", Package, "Pantry"],
              ["freezer", Snowflake, "Freezer"],
            ] as const).map(([loc, Icon, label]) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocation(loc)}
                className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all ${
                  location === loc ? "bg-[#2b6954] text-white shadow-sm" : "text-[#003527]/60 hover:text-[#003527]"
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={!text.trim() || isLoading}
            className="w-full h-11 bg-[#003527] text-white rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-[#2b6954] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Adding items...</>
            ) : (
              <><Sparkles className="w-4 h-4" /> Add All</>
            )}
          </button>

          {done.length > 0 && (
            <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm text-green-800">
              ✓ Added {done.length} item{done.length !== 1 ? "s" : ""}: {done.join(", ")}
            </div>
          )}
          {failed.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
              Failed to add: {failed.join(", ")}
            </div>
          )}
        </form>
      )}
    </div>
  );
}
