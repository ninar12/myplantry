"use client";

import { useState, useEffect, useRef } from "react";
import { usePantry } from "@/context/PantryContext";
import { PantryItem } from "@/lib/types";
import { fetchShelfLife, pickShelfLifeDays } from "@/lib/shelfLife";
import { PANTRY_CATEGORIES, CATEGORY_NAMES, getCategory, normalizeCategory, hasWord, storageFor } from "@/lib/categories";
import Image from "next/image";
import {
  Trash2, PackageOpen, Package, Pencil, FlaskConical,
  Check, X, Sparkles, Search, ChevronDown,
} from "lucide-react";

type UrgencyLevel = "critical" | "warning" | "fresh" | "expired";

function getUrgency(dateString: string): { level: UrgencyLevel; days: number; label: string } {
  const days = Math.ceil((new Date(dateString).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (days < 0)  return { level: "expired",  days, label: "Expired" };
  if (days <= 2) return { level: "critical", days, label: days === 0 ? "Today" : `${days}d left` };
  if (days <= 7) return { level: "warning",  days, label: `${days}d left` };
  return         { level: "fresh",    days, label: `${days} days` };
}

const URGENCY_ORDER: Record<UrgencyLevel, number> = { critical: 0, warning: 1, fresh: 2, expired: 3 };

type EditForm = {
  name: string; category: string; quantity: number; amount: string;
  expiration_date: string; location: "fridge" | "pantry" | "freezer";
};

// Item-level emoji — checks name keywords, falls back to category emoji
const ITEM_EMOJI_MAP: [string[], string][] = [
  // Checked first: names that contain a food word but aren't that food
  [["foil", "plastic wrap", "food wrap", "cling", "parchment", "wax paper", "paper towel", "napkin", "trash bag", "ziploc"], "🧻"],
  [["baking mix", "cake mix", "pancake mix", "sprinkle", "sugar", "flour", "frosting"], "🧁"],
  [["dumpling", "dumplin", "gyoza", "potsticker"], "🥟"],
  [["cinnamon", "cajun", "spice", "seasoning", "chipotle", "paprika", "cumin", "oregano", "turmeric", "nutmeg"], "🧂"],
  [["pumpkin"],                             "🎃"],
  [["sesame oil", "vegetable oil", "canola oil", "avocado oil", "coconut oil"], "🫙"],
  // Fruit
  [["strawberry", "strawberries"],          "🍓"],
  [["blueberry", "blueberries"],            "🫐"],
  [["raspberry", "raspberries"],            "🍓"],
  [["blackberry", "blackberries"],          "🍇"],
  [["cherry", "cherries"],                  "🍒"],
  [["apple", "apples"],                     "🍎"],
  [["banana", "bananas"],                   "🍌"],
  [["lemon", "lemons"],                     "🍋"],
  [["lime", "limes"],                       "🍋"],
  [["orange", "oranges"],                   "🍊"],
  [["grape", "grapes"],                     "🍇"],
  [["watermelon"],                          "🍉"],
  [["peach", "peaches"],                    "🍑"],
  [["pear", "pears"],                       "🍐"],
  [["pineapple"],                           "🍍"],
  [["mango", "mangoes"],                    "🥭"],
  [["coconut"],                             "🥥"],
  [["kiwi"],                                "🥝"],
  [["melon", "cantaloupe", "honeydew"],     "🍈"],
  [["plum", "plums"],                       "🍑"],
  // Vegetables
  [["tomato", "tomatoes"],                  "🍅"],
  [["potato", "potatoes"],                  "🥔"],
  [["sweet potato", "yam"],                 "🍠"],
  [["carrot", "carrots"],                   "🥕"],
  [["broccoli"],                            "🥦"],
  [["spinach", "kale", "chard"],            "🥬"],
  [["lettuce", "arugula", "salad greens"],  "🥬"],
  [["cucumber", "cucumbers"],               "🥒"],
  [["bell pepper", "pepper", "peppers"],    "🫑"],
  [["jalapeño", "jalapeno", "chili"],       "🌶️"],
  [["garlic"],                              "🧄"],
  [["onion", "onions", "shallot"],          "🧅"],
  [["avocado", "avocados"],                 "🥑"],
  [["corn", "maize"],                       "🌽"],
  [["mushroom", "mushrooms"],               "🍄"],
  [["eggplant", "aubergine"],               "🍆"],
  [["celery"],                              "🥬"],
  [["zucchini", "courgette"],               "🥒"],
  [["cauliflower"],                         "🥦"],
  [["asparagus"],                           "🫛"],
  [["peas", "edamame", "beans"],            "🫛"],
  // Protein
  [["chicken"],                             "🍗"],
  [["turkey"],                              "🦃"],
  [["beef", "steak", "ground beef"],        "🥩"],
  [["pork", "ham"],                         "🥩"],
  [["bacon"],                               "🥓"],
  [["sausage", "hot dog", "bratwurst"],     "🌭"],
  [["salmon", "tuna", "tilapia", "cod"],    "🐟"],
  [["shrimp", "prawns"],                    "🍤"],
  [["crab", "lobster"],                     "🦞"],
  [["egg", "eggs"],                         "🥚"],
  [["tofu"],                                "🫘"],
  // Dairy
  [["milk"],                                "🥛"],
  [["butter"],                              "🧈"],
  [["cheese"],                              "🧀"],
  [["yogurt", "yoghurt"],                   "🫙"],
  [["cream", "whipped cream"],              "🥛"],
  [["ice cream"],                           "🍦"],
  // Grains & Bread
  [["bread", "sourdough", "baguette"],      "🍞"],
  [["rice"],                                "🍚"],
  [["pasta", "spaghetti", "penne", "noodle"],"🍝"],
  [["flour"],                               "🌾"],
  [["oat", "oatmeal", "granola"],           "🥣"],
  [["cereal"],                              "🥣"],
  [["bagel"],                               "🥯"],
  [["croissant"],                           "🥐"],
  [["tortilla", "wrap"],                    "🫓"],
  [["pretzel"],                             "🥨"],
  [["waffle", "pancake"],                   "🧇"],
  [["cracker", "crackers"],                 "🫙"],
  // Condiments & Sauces
  [["jam", "jelly", "preserve", "marmalade"],"🍯"],
  [["honey"],                               "🍯"],
  [["ketchup", "catsup"],                   "🍅"],
  [["hot sauce", "sriracha", "tabasco"],    "🌶️"],
  [["mustard"],                             "🫙"],
  [["mayonnaise", "mayo"],                  "🫙"],
  [["soy sauce", "tamari"],                 "🫙"],
  [["olive", "olives", "olive oil"],         "🫒"],
  [["vinegar"],                             "🫙"],
  [["salsa"],                               "🍅"],
  [["peanut butter", "almond butter"],      "🥜"],
  [["maple syrup", "syrup"],                "🍯"],
  // Pantry staples
  [["salt"],                                "🧂"],
  [["coffee", "espresso"],                  "☕"],
  [["tea"],                                 "🍵"],
  [["chocolate", "cocoa"],                  "🍫"],
  [["almond", "almonds", "cashew", "walnut", "nuts", "peanut"],"🥜"],
  [["chips", "crisps"],                     "🍟"],
  [["popcorn"],                             "🍿"],
  [["cookie", "cookies"],                   "🍪"],
  [["cake", "muffin", "cupcake"],           "🎂"],
  [["pizza"],                               "🍕"],
  // Beverages
  [["juice", "lemonade"],                   "🧃"],
  [["water", "sparkling water"],            "💧"],
  [["wine"],                                "🍷"],
  [["beer", "ale", "lager"],                "🍺"],
  [["soda", "cola", "pop"],                 "🥤"],
  [["smoothie"],                            "🥤"],
];

// What kind of food it is. Where it's kept (fridge, freezer, shelf) is shown
// separately, as a tag and a filter, so frozen chicken is still meat.
function itemCategory(item: PantryItem): string {
  return normalizeCategory(item.category, item.name);
}

type StorageFilter = "all" | PantryItem["location"];
const STORAGE_FILTERS: { value: StorageFilter; label: string }[] = [
  { value: "all",     label: "All" },
  { value: "fridge",  label: "Fridge" },
  { value: "freezer", label: "❄ Freezer" },
  { value: "pantry",  label: "Shelf" },
];

function getItemEmoji(name: string, category: string): string {
  const lower = name.toLowerCase();
  for (const [keywords, emoji] of ITEM_EMOJI_MAP) {
    if (keywords.some((k) => hasWord(lower, k))) return emoji;
  }
  return getCategory(normalizeCategory(category, name)).emoji;
}

export default function PantryList({ onCook }: { onCook?: () => void } = {}) {
  const { items, removeItem, toggleOpened, updateItem } = usePantry();
  // Name tags only matter once more than one person has added to this pantry.
  const isShared = new Set(items.map((i) => i.added_by_name).filter(Boolean)).size > 1;
  const [editingId,        setEditingId]        = useState<string | null>(null);
  const [usingId,          setUsingId]          = useState<string | null>(null);
  const [tappedId,         setTappedId]         = useState<string | null>(null);
  const [search,           setSearch]           = useState("");
  const [storage,          setStorage]          = useState<StorageFilter>("all");
  const [customPct,        setCustomPct]        = useState("");
  const [expiryWarningDays, setExpiryWarningDays] = useState<number>(3);

  useEffect(() => {
    fetch("/api/profile")
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.preferences?.expiry_warning_days) setExpiryWarningDays(data.preferences.expiry_warning_days); })
      .catch(() => {});
  }, []);
  const [editForm,  setEditForm]    = useState<EditForm>({
    name: "", category: "", quantity: 1, amount: "", expiration_date: "", location: "fridge",
  });
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [confirmClearExpired, setConfirmClearExpired] = useState(false);
  const [insightOpen, setInsightOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  // Remember which panels were open between visits (this device only).
  useEffect(() => {
    setInsightOpen(localStorage.getItem("plantry-insight-open") === "1");
    try {
      const saved = JSON.parse(localStorage.getItem("plantry-collapsed-categories") ?? "[]");
      if (Array.isArray(saved)) setCollapsed(new Set(saved.filter((x): x is string => typeof x === "string")));
    } catch { /* ignore bad saved value */ }
  }, []);

  const applyUse = async (item: PantryItem, percent: number) => {
    setUsingId(null);
    if (percent >= 100) {
      if (item.quantity > 1) {
        // Move to next unit: decrement quantity, reset opened, recalculate expiry
        let expiration_date = item.expiration_date;
        const data = await fetchShelfLife(item.name);
        if (data) {
          // New unit starts fresh — opened resets to false right below, so use that
          // here too rather than the just-finished unit's (possibly opened) state.
          const days = pickShelfLifeDays(data, item.location, false);
          expiration_date = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
        } // else: lookup failed — keep existing date
        const safeExpiry = expiration_date.split("T")[0];
        await updateItem(item.id, { quantity: item.quantity - 1, opened: false, expiration_date: safeExpiry });
        return;
      }
      removeItem(item.id);
      return;
    }
    // percent is an absolute fraction of one whole unit (e.g. 25% = 0.25), not a
    // fraction of whatever's currently left — using 25% twice should land at 0.50,
    // not 0.5625 (25% of the already-reduced 0.75). See NRH-73/NRH-150.
    const remaining = parseFloat((item.quantity - percent / 100).toFixed(2));
    if (remaining <= 0) removeItem(item.id);
    else updateItem(item.id, { quantity: remaining });
  };

  // Guards against out-of-order responses: a fast keystroke can fire a recalc that
  // resolves after a later one (e.g. typing "chicken" fires a lookup per character —
  // debounced below, but a location change while a name lookup is still in flight
  // hits this too). Only the most recently *started* call is allowed to write back.
  const recalcTokenRef = useRef(0);
  const nameDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const recalcExpiry = async (name: string, location: EditForm["location"], opened: boolean) => {
    const token = ++recalcTokenRef.current;
    setIsRecalculating(true);
    try {
      const data = await fetchShelfLife(name);
      if (token !== recalcTokenRef.current) return; // superseded by a newer recalc
      if (data) {
        const days = pickShelfLifeDays(data, location, opened);
        const expiration_date = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
          .toISOString()
          .split("T")[0];
        setEditForm((f) => ({ ...f, expiration_date }));
      } // else: lookup failed — leave existing date
    } finally {
      if (token === recalcTokenRef.current) setIsRecalculating(false);
    }
  };

  // Name recalc is triggered on every keystroke — debounce it so we're not firing a
  // shelf-life lookup (often a ~1-5s Gemini fallback call) per character typed.
  const recalcExpiryDebounced = (name: string, location: EditForm["location"], opened: boolean) => {
    if (nameDebounceRef.current) clearTimeout(nameDebounceRef.current);
    nameDebounceRef.current = setTimeout(() => recalcExpiry(name, location, opened), 500);
  };

  const cancelPendingRecalc = () => {
    if (nameDebounceRef.current) clearTimeout(nameDebounceRef.current);
    recalcTokenRef.current++; // invalidate any in-flight recalc response
  };

  const startEdit = (item: PantryItem) => {
    setEditingId(item.id);
    setEditForm({
      name: item.name, category: normalizeCategory(item.category, item.name), quantity: item.quantity,
      amount: item.amount ?? "", expiration_date: item.expiration_date.split("T")[0],
      location: item.location,
    });
  };

  const saveEdit = async () => {
    if (!editingId) return;
    cancelPendingRecalc();

    // editForm.expiration_date is already kept current by recalcExpiry as the user
    // edits the name/location (the Save button is disabled while isRecalculating is
    // true, so this is never stale) — and it respects a manual edit to the date field
    // too. No need to hit /api/shelf-life a second time here.
    const expiration_date = new Date(editForm.expiration_date).toISOString();

    updateItem(editingId, {
      name: editForm.name.trim(), category: editForm.category.trim(),
      quantity: editForm.quantity, amount: editForm.amount.trim() || undefined,
      expiration_date,
      location: editForm.location,
    });
    setEditingId(null);
  };

  if (items.length === 0) {
    return (
      <div
        className="rounded-2xl flex flex-col items-center justify-center py-20 px-6 text-center"
        style={{ background: "#ffffff", border: "1px solid #e4e2de" }}
      >
        <Image src="/myplantry_logo1.png" alt="" width={120} height={120} className="mb-5 drop-shadow-md" aria-hidden="true" />
        <h3
          className="font-bold text-base mb-1"
          style={{ fontFamily: "var(--font-plus-jakarta), sans-serif", color: "#003527" }}
        >
          Your larder is empty
        </h3>
        <p className="text-sm" style={{ color: "#707974" }}>Add some ingredients to get started.</p>
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const filteredItems = items
    .filter(i => storage === "all" || i.location === storage)
    .filter(i => !q || i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q));
  const storageCount = (f: StorageFilter) => f === "all" ? items.length : items.filter(i => i.location === f).length;

  // Partition items
  const expiredItems = filteredItems.filter(i => getUrgency(i.expiration_date).level === "expired");
  const activeItems  = filteredItems.filter(i => getUrgency(i.expiration_date).level !== "expired");

  // Group active items into the fixed category list, in its order, soonest-expiring first.
  const sections = PANTRY_CATEGORIES
    .map(category => ({
      category,
      list: activeItems
        .filter(i => itemCategory(i) === category.name)
        .sort((a, b) => {
          const ua = getUrgency(a.expiration_date), ub = getUrgency(b.expiration_date);
          return URGENCY_ORDER[ua.level] !== URGENCY_ORDER[ub.level]
            ? URGENCY_ORDER[ua.level] - URGENCY_ORDER[ub.level]
            : ua.days - ub.days;
        }),
    }))
    .filter(s => s.list.length > 0);

  const renderItemCard = (item: PantryItem) => {
    const { level, days } = getUrgency(item.expiration_date);
    const isEditing = editingId === item.id;

    if (isEditing) {
      return (
        <div key={item.id} className="px-4 py-4 border-t border-foreground/5 first:border-t-0 bg-background/50" style={{ background: "#ffffff", border: "1px solid #bfc9c3" }}>
          <div className="grid grid-cols-2 gap-2.5 mb-3">
            {[
              { key: "name",            label: "Name",    type: "text", value: editForm.name,            onChange: (v: string) => { const loc = storageFor(v, editForm.location); setEditForm(f => ({ ...f, name: v, location: loc })); recalcExpiryDebounced(v, loc, items.find(i => i.id === editingId)?.opened ?? false); } },
              { key: "amount",          label: "Amount",  type: "text", value: editForm.amount,          onChange: (v: string) => setEditForm(f => ({ ...f, amount: v })), placeholder: "e.g. 500g" },
              { key: "expiration_date", label: "Expires", type: "date", value: editForm.expiration_date, onChange: (v: string) => setEditForm(f => ({ ...f, expiration_date: v })) },
            ].map(({ key, label: lbl, type, value, onChange, placeholder }) => (
              <div key={key} className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "#707974" }}>{lbl}</label>
                <input
                  type={type} value={value} placeholder={placeholder}
                  onChange={e => onChange(e.target.value)}
                  className="text-sm rounded-xl px-3 py-2 outline-none transition-all"
                  style={{ background: "#f5f3ef", border: "1px solid #bfc9c3", color: "#1b1c1a" }}
                />
              </div>
            ))}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "#707974" }}>Category</label>
              <select
                value={editForm.category}
                onChange={e => setEditForm(f => ({ ...f, category: e.target.value }))}
                className="text-sm rounded-xl px-3 py-2 outline-none"
                style={{ background: "#f5f3ef", border: "1px solid #bfc9c3", color: "#1b1c1a" }}
              >
                {CATEGORY_NAMES.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "#707974" }}>Quantity</label>
              <input
                type="number" min={1} value={editForm.quantity}
                onChange={e => setEditForm(f => ({ ...f, quantity: Math.max(1, Number(e.target.value)) }))}
                className="text-sm rounded-xl px-3 py-2 outline-none"
                style={{ background: "#f5f3ef", border: "1px solid #bfc9c3", color: "#1b1c1a" }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "#707974" }}>Location</label>
              <select
                value={editForm.location}
                onChange={e => {
                  const location = e.target.value as EditForm["location"];
                  setEditForm(f => ({ ...f, location }));
                  recalcExpiry(editForm.name, location, items.find(i => i.id === editingId)?.opened ?? false);
                }}
                className="text-sm rounded-xl px-3 py-2 outline-none"
                style={{ background: "#f5f3ef", border: "1px solid #bfc9c3", color: "#1b1c1a" }}
              >
                <option value="fridge">Fridge</option>
                <option value="pantry">Shelf</option>
                <option value="freezer">Freezer</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={saveEdit} disabled={isRecalculating} className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl text-white transition-all hover:opacity-90 disabled:opacity-60" style={{ background: "linear-gradient(135deg, #003527 0%, #064e3b 100%)" }}>
              <Check className="w-3.5 h-3.5" /> {isRecalculating ? "Recalculating…" : "Save"}
            </button>
            <button onClick={() => { cancelPendingRecalc(); setEditingId(null); }} className="flex items-center gap-1.5 text-xs font-medium px-4 py-2 rounded-xl transition-colors" style={{ background: "#f5f3ef", color: "#404944" }}>
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          </div>
        </div>
      );
    }


    const tone = {
      critical: "text-red-600",
      warning:  "text-amber-700",
      fresh:    "text-muted-foreground",
      expired:  "text-foreground/40",
    }[level];
    const qty = item.quantity !== 1
      ? `×${item.quantity % 1 === 0 ? item.quantity : item.quantity.toFixed(2).replace(/\.?0+$/, "")}`
      : null;

    const isTapped = tappedId === item.id;
    const iconBtn = "p-2 rounded-lg text-muted-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary/30";

    return (
      <div
        key={item.id}
        className={`group relative flex items-center gap-3 px-4 py-2.5 border-t border-foreground/5 first:border-t-0 cursor-pointer transition-colors ${isTapped ? "bg-muted/40" : "hover:bg-muted/20"}`}
        onClick={() => setTappedId(isTapped ? null : item.id)}
      >
        <span className="text-lg w-6 text-center flex-shrink-0 select-none" aria-hidden="true">
          {getItemEmoji(item.name, item.category)}
        </span>

        <div className="flex-1 min-w-0">
          <p className="flex items-center gap-1.5 min-w-0 text-sm">
            <span className={`font-medium capitalize truncate ${level === "expired" ? "line-through text-foreground/40" : "text-foreground"}`}>{item.name}</span>
            {item.location === "freezer" && (
              <span className="flex-shrink-0 text-[11px] font-medium text-sky-700 bg-sky-50 border border-sky-100 rounded-full px-1.5 py-px">❄ Freezer</span>
            )}
            {item.opened && <span className="flex-shrink-0 text-[11px] text-amber-700">· opened</span>}
          </p>
          {isShared && item.added_by_name && (
            <p className="text-[11px] text-foreground/45 leading-tight">added by {item.added_by_name}</p>
          )}
        </div>

        {(item.amount || qty) && (
          <span className="text-xs text-muted-foreground text-right break-words max-w-[40%]">
            {[item.amount, qty].filter(Boolean).join(" ")}
          </span>
        )}

        {/* Actions (shown on hover, focus or tap) */}
        <div className={`items-center gap-0.5 flex-shrink-0 ${isTapped ? "flex" : "hidden group-hover:flex focus-within:flex"}`}>
          <button
            onClick={(e) => { e.stopPropagation(); toggleOpened(item.id); }}
            className={`${iconBtn} hover:bg-muted hover:text-foreground`}
            aria-label={item.opened ? "Opened (tap to mark sealed)" : "Sealed (tap to mark opened)"}
            title={item.opened ? "Opened (tap to mark sealed)" : "Sealed (tap to mark opened)"}
          >
            {item.opened ? <PackageOpen className="w-4 h-4" /> : <Package className="w-4 h-4" />}
          </button>
          <div className="relative">
            <button
              onClick={(e) => { e.stopPropagation(); setUsingId(usingId === item.id ? null : item.id); setCustomPct(""); }}
              className={`${iconBtn} hover:bg-muted hover:text-secondary`}
              aria-label="Use ingredient"
              title="Use ingredient"
            >
              <FlaskConical className="w-4 h-4" />
            </button>
            {usingId === item.id && (
              <div className="absolute right-0 top-full mt-1 z-20 rounded-2xl shadow-xl p-3 min-w-[148px] bg-card border border-foreground/10" onClick={e => e.stopPropagation()}>
                <p className="text-[10px] font-semibold uppercase tracking-wider mb-2 px-1 text-muted-foreground">Used how much?</p>
                <div className="flex flex-col gap-1">
                  {[25, 50, 75, 100].map(pct => (
                    <button key={pct} onClick={() => applyUse(item, pct)}
                      className={`text-xs font-medium px-3 py-1.5 rounded-lg text-left transition-colors ${pct === 100 ? "text-red-600 hover:bg-red-50" : "text-foreground hover:bg-muted/60"}`}
                    >
                      {pct}%{pct === 100 ? (item.quantity > 1 ? " — open next" : " — all of it") : ""}
                    </button>
                  ))}
                  <div className="flex items-center gap-1 mt-1 pt-1 border-t border-muted">
                    <input
                      type="number" min={1} max={100} placeholder="Custom %" value={customPct}
                      onChange={e => setCustomPct(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") { const v = Math.min(100, Math.max(1, Number(customPct))); if (v) applyUse(item, v); } }}
                      className="w-full text-xs rounded-lg px-2 py-1.5 outline-none bg-background border border-border text-foreground"
                    />
                    <button
                      onClick={() => { const v = Math.min(100, Math.max(1, Number(customPct))); if (v) applyUse(item, v); }}
                      disabled={!customPct}
                      className="text-xs font-semibold px-2 py-1.5 rounded-lg disabled:opacity-30 text-white bg-foreground"
                    >Go</button>
                  </div>
                </div>
              </div>
            )}
          </div>
          <button onClick={(e) => { e.stopPropagation(); startEdit(item); }} className={`${iconBtn} hover:bg-muted hover:text-foreground`} aria-label="Edit">
            <Pencil className="w-4 h-4" />
          </button>
          <button onClick={(e) => { e.stopPropagation(); removeItem(item.id); }} className={`${iconBtn} hover:bg-red-50 hover:text-red-600`} aria-label="Delete">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <span className={`text-xs font-semibold w-12 text-right flex-shrink-0 ${tone}`}>
          {level === "expired" ? "expired" : days === 0 ? "Today" : days >= 60 ? `${Math.round(days / 30)} mo` : `${days}d`}
        </span>
      </div>
    );
  };

  // Items to use up soon (by the threshold set in Profile), soonest first.
  const useSoon = items
    .filter(i => {
      const { days } = getUrgency(i.expiration_date);
      return days >= 0 && days <= expiryWarningDays;
    })
    .sort((a, b) => getUrgency(a.expiration_date).days - getUrgency(b.expiration_date).days);
  const allExpired = items.filter(i => getUrgency(i.expiration_date).level === "expired");
  const categoryCount = new Set(items.map(itemCategory)).size;

  const cap = (name: string) => name.replace(/\b\w/g, c => c.toUpperCase());
  const insightHeadline = useSoon.length === 0
    ? "Everything looks fresh"
    : useSoon.length === 1
      ? `Use your ${cap(useSoon[0].name)} soon`
      : useSoon.length === 2
        ? `${cap(useSoon[0].name)} and ${cap(useSoon[1].name)} to use soon`
        : `${cap(useSoon[0].name)}, ${cap(useSoon[1].name)} + ${useSoon.length - 2} more to use soon`;

  const toggleInsight = () => {
    const next = !insightOpen;
    setInsightOpen(next);
    localStorage.setItem("plantry-insight-open", next ? "1" : "0");
  };

  const toggleCategory = (name: string) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      localStorage.setItem("plantry-collapsed-categories", JSON.stringify([...next]));
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-4 w-full max-w-3xl">
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-foreground/40" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search ingredients…"
          aria-label="Search ingredients"
          className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-card border border-foreground/10 text-foreground placeholder:text-foreground/40 focus:outline-none focus:ring-2 focus:ring-secondary/30 focus:border-secondary transition-colors"
        />
      </div>

      {/* ── Larder Insight (tap to expand) ── */}
      <div className="rounded-2xl overflow-hidden text-white bg-gradient-to-br from-[#003527] to-[#064e3b] shadow-sm">
        <button
          onClick={toggleInsight}
          aria-expanded={insightOpen}
          className="w-full flex items-center gap-3 px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <span className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 bg-white/15">
            <Sparkles className="w-4 h-4" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-widest text-[#95d3ba]/80">Larder Insight</span>
            <span className="block text-sm font-semibold truncate">{insightHeadline}</span>
          </span>
          <ChevronDown className={`w-4 h-4 flex-shrink-0 text-white/70 transition-transform ${insightOpen ? "rotate-180" : ""}`} />
        </button>
        {insightOpen && (
          <div className="px-4 pb-4 sm:pl-[60px] text-sm leading-relaxed text-white/85">
            <p>
              {useSoon.length > 0
                ? `${useSoon.length === 1 ? "This expires" : `These ${useSoon.length} expire`} within ${expiryWarningDays} day${expiryWarningDays !== 1 ? "s" : ""}. Cook ${useSoon.length === 1 ? "it" : "them"} first:`
                : `You have ${items.length} ingredient${items.length !== 1 ? "s" : ""} and nothing is about to expire.`}
            </p>
            {useSoon.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {useSoon.slice(0, 8).map(item => {
                  const { days } = getUrgency(item.expiration_date);
                  return (
                    <span key={item.id} className="inline-flex items-center gap-1.5 bg-card text-foreground rounded-full px-2.5 py-1 text-xs font-semibold">
                      <span aria-hidden="true">{getItemEmoji(item.name, item.category)}</span>
                      <span className="capitalize">{item.name}</span>
                      <span className={days <= 2 ? "text-red-600" : "text-amber-700"}>{days === 0 ? "today" : `${days}d`}</span>
                    </span>
                  );
                })}
              </div>
            )}
            {onCook && (
              <button
                onClick={onCook}
                className="mt-3.5 inline-flex items-center gap-1.5 bg-[#FFC629] text-[#003527] font-semibold text-sm px-4 py-2 rounded-xl hover:brightness-105 active:scale-[0.98] transition-all"
              >
                <Sparkles className="w-4 h-4" />
                {useSoon.length > 0 ? "Make a recipe with these" : "Make a recipe"}
              </button>
            )}
            <p className="text-xs text-white/55 mt-3">
              {items.length} item{items.length !== 1 ? "s" : ""} · {categoryCount} categor{categoryCount !== 1 ? "ies" : "y"}
              {allExpired.length > 0 && ` · ${allExpired.length} expired`}
            </p>
          </div>
        )}
      </div>

      {/* ── Where it's kept ── */}
      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5" role="group" aria-label="Show items kept in">
        {STORAGE_FILTERS.map(({ value, label }) => {
          const on = storage === value;
          const count = storageCount(value);
          if (value !== "all" && count === 0) return null;
          return (
            <button
              key={value}
              onClick={() => setStorage(value)}
              aria-pressed={on}
              className={`flex-shrink-0 text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary/30 ${on ? "bg-[#003527] text-white border-[#003527]" : "bg-card text-muted-foreground border-foreground/10 hover:text-foreground"}`}
            >
              {label} <span className={on ? "text-white/70" : "text-foreground/40"}>{count}</span>
            </button>
          );
        })}
      </div>

      {/* ── Category cards ── */}
      {sections.length === 0 && expiredItems.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-8">
          {q ? <>Nothing matches &ldquo;{search}&rdquo;.</> : "Nothing kept here."}
        </p>
      )}
      {sections.map(({ category, list }) => {
        const isCollapsed = collapsed.has(category.name) && !q;
        return (
          <section key={category.name} className="bg-card rounded-2xl border border-foreground/10 shadow-sm overflow-visible">
            <button
              onClick={() => toggleCategory(category.name)}
              aria-expanded={!isCollapsed}
              className="w-full flex items-center gap-3 px-4 py-3 text-left rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary/30"
            >
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-base flex-shrink-0 ${category.tint}`} aria-hidden="true">
                {category.emoji}
              </span>
              <h3 className="flex-1 text-base font-bold text-foreground">{category.name}</h3>
              <span className="text-xs font-semibold text-muted-foreground">{list.length}</span>
              <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isCollapsed ? "-rotate-90" : ""}`} />
            </button>
            {!isCollapsed && (
              <div className="border-t border-foreground/5">
                {list.map(item => renderItemCard(item))}
              </div>
            )}
          </section>
        );
      })}

      {/* ── Expired ── */}
      {expiredItems.length > 0 && (
        <section className="rounded-2xl border border-dashed border-border">
          <div className="flex items-center gap-2 px-4 py-3">
            <h3 className="flex-1 text-sm text-muted-foreground">
              {expiredItems.length} expired item{expiredItems.length !== 1 ? "s" : ""}
            </h3>
            {confirmClearExpired ? (
              <span className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Remove {expiredItems.length}?</span>
                <button
                  onClick={() => { expiredItems.forEach(item => removeItem(item.id)); setConfirmClearExpired(false); }}
                  className="text-xs font-bold px-3 py-1.5 rounded-full bg-red-600 text-white"
                >
                  Clear
                </button>
                <button
                  onClick={() => setConfirmClearExpired(false)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-full bg-muted/60 text-muted-foreground"
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                onClick={() => setConfirmClearExpired(true)}
                className="text-xs font-semibold px-3 py-1.5 rounded-full bg-muted/60 text-muted-foreground hover:text-foreground"
              >
                Clear
              </button>
            )}
          </div>
          <div className="border-t border-dashed border-border">
            {expiredItems.map(item => renderItemCard(item))}
          </div>
        </section>
      )}
    </div>
  );
}
