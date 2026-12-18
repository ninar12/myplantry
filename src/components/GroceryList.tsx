"use client";

import { useState, useMemo, useRef, useEffect, useId } from "react";
import { usePantry } from "@/context/PantryContext";
import { fetchShelfLife } from "@/lib/shelfLife";
import { normalizeCategory } from "@/lib/categories";
import Image from "next/image";
import {
  Plus, Tag, Trash2, Loader2, CheckCircle2,
  AlertCircle, Apple, Beef, Milk, Package, PackagePlus, Wheat, Archive, Layers,
  Pencil, Check, X, Minus,
} from "lucide-react";

const AUTO_ADD_KEY = "plantry-grocery-auto-add";

const CATEGORIES = ["Produce", "Dairy", "Meat", "Grains", "Canned Goods", "Pantry", "Other"];

function classifyItem(name: string): string {
  const n = name.toLowerCase();
  const rules: [string[], string][] = [
    [["apple","banana","orange","grape","berry","berries","strawberry","blueberry","raspberry","peach","plum","mango","pineapple","watermelon","melon","lemon","lime","avocado","tomato","lettuce","spinach","kale","arugula","broccoli","cauliflower","carrot","celery","cucumber","zucchini","squash","pepper","onion","garlic","potato","sweet potato","corn","peas","green bean","asparagus","mushroom","cilantro","parsley","basil","mint","ginger","beet","radish","cabbage","chard","leek","shallot","scallion","eggplant","yam","fig","cherry","kiwi","papaya","guava","coconut","produce","fruit","vegetable","veggie"], "Produce"],
    [["milk","cheese","yogurt","butter","cream","sour cream","cream cheese","cottage cheese","half and half","heavy cream","kefir","buttermilk","cheddar","mozzarella","parmesan","brie","gouda","feta","swiss","provolone","ricotta","egg","eggs","dairy","oat milk","almond milk","soy milk"], "Dairy"],
    [["chicken","beef","pork","turkey","lamb","duck","ground beef","ground turkey","steak","bacon","sausage","ham","salami","pepperoni","prosciutto","deli","hot dog","bratwurst","chorizo","brisket","ribs","lunchmeat","salmon","tuna","shrimp","fish","cod","tilapia","halibut","sardine","anchovy","crab","lobster","scallop","oyster","clam","mussels","squid","meat","seafood","poultry"], "Meat"],
    [["bread","rice","pasta","flour","oat","oatmeal","cereal","quinoa","barley","farro","tortilla","wrap","bagel","english muffin","pita","noodle","ramen","couscous","couscous","bulgur","polenta","cornmeal","cracker","granola","grains","wheat","sourdough","baguette"], "Grains"],
    [["canned","soup","beans","lentils","chickpeas","tomato sauce","tomato paste","coconut milk","broth","stock","diced tomatoes","crushed tomatoes","tomato can","bean","lentil","chickpea","butter beans"], "Canned Goods"],
    [["oil","olive oil","vegetable oil","vinegar","soy sauce","hot sauce","ketchup","mustard","mayo","mayonnaise","relish","pickle","jam","jelly","honey","syrup","peanut butter","almond butter","tahini","hummus","dressing","aioli","bbq sauce","ranch","balsamic","sesame oil","sugar","salt","pepper","spice","seasoning","baking powder","baking soda","yeast","vanilla","cinnamon","paprika","cumin","turmeric","oregano","thyme","rosemary","chili powder","cayenne","nutmeg","cocoa","chocolate chips","cornstarch","bread crumbs","frozen","ice cream","chip","chips","popcorn","pretzel","cookie","candy","chocolate","nut","almonds","cashews","walnuts","peanuts","trail mix","dried fruit","jerky","protein bar","granola bar","water","juice","soda","coffee","tea","kombucha","lemonade","wine","beer","energy drink","sports drink"], "Pantry"],
  ];
  // Compound ingredient names (e.g. "butter beans", "peanut butter") can contain a keyword
  // for the wrong category as a substring — pick the longest matching keyword across all
  // rules rather than the first rule in array order, so the more specific match wins.
  let best: { keyword: string; category: string } | null = null;
  for (const [keywords, cat] of rules) {
    for (const k of keywords) {
      if (n.includes(k) && (!best || k.length > best.keyword.length)) {
        best = { keyword: k, category: cat };
      }
    }
  }
  return best?.category ?? "Other";
}

// /api/shelf-life classifies against the pantry's category list (src/lib/categories.ts,
// also used in its prompt). Map that down to this list's categories.
const PANTRY_TO_GROCERY: Record<string, string> = {
  "Produce": "Produce",
  "Dairy & Eggs": "Dairy",
  "Meat, Fish & Tofu": "Meat",
  "Grains & Bread": "Grains",
  "Canned & Jarred": "Canned Goods",
  "Baking & Spices": "Pantry",
  "Sauces & Oils": "Pantry",
  "Snacks & Drinks": "Pantry",
  "Frozen": "Other",
  "Household": "Other",
  "Other": "Other",
};

const CATEGORY_ICON: Record<string, React.ElementType> = {
  Produce:       Apple,
  Dairy:         Milk,
  Meat:          Beef,
  Grains:        Wheat,
  "Canned Goods":Archive,
  Pantry:        Package,
  Other:         Layers,
};

const CATEGORY_COLOR: Record<string, { bg: string; icon: string }> = {
  Produce:       { bg: "#dcfce7", icon: "#15803d" },
  Dairy:         { bg: "#ede9fe", icon: "#6d28d9" },
  Meat:          { bg: "#fee2e2", icon: "#b91c1c" },
  Grains:        { bg: "#fef9c3", icon: "#a16207" },
  "Canned Goods":{ bg: "#ffedd5", icon: "#c2410c" },
  Pantry:        { bg: "#cce6d9", icon: "#003527" },
  Other:         { bg: "#f5f3ef", icon: "#404944" },
};

export default function GroceryList() {
  const { groceryItems, addGroceryItem, removeGroceryItem, markGroceryBought, setGroceryBought, updateGroceryItem, checkPantryDuplicate } = usePantry();
  // One item open for editing at a time, across every section on the page.
  const [editingId, setEditingId] = useState<string | null>(null);
  const saveEdit = (id: string, updates: GroceryEdit) => {
    setEditingId(null);
    updateGroceryItem(id, updates);
  };
  // Auto-add: checking an item off moves it straight into the pantry, so there's
  // nothing left to enter after unloading the bags. Off: checked items wait in
  // "In Cart" and go to the pantry only when you tap Add. Kept per device.
  const [autoAdd, setAutoAdd] = useState(true);
  useEffect(() => {
    setAutoAdd(localStorage.getItem(AUTO_ADD_KEY) !== "0");
  }, []);
  const toggleAutoAdd = () => {
    setAutoAdd(prev => {
      localStorage.setItem(AUTO_ADD_KEY, prev ? "0" : "1");
      return !prev;
    });
  };
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Other");
  const [categoryManuallySet, setCategoryManuallySet] = useState(false);
  // Mirrors categoryManuallySet for the debounced classifier below, which reads it
  // from inside a setTimeout closure where the state value would otherwise be stale.
  const categoryManuallySetRef = useRef(false);
  const [isAdding, setIsAdding] = useState(false);
  const [movingIds, setMovingIds] = useState<Set<string>>(new Set());
  const [pendingItem, setPendingItem] = useState<{ name: string; category: string } | null>(null);
  const [duplicateInfo, setDuplicateInfo] = useState<{ name: string; daysLeft: number } | null>(null);

  // classifyItem() gives an instant local guess so the category dropdown isn't blank
  // while typing; this debounced AI lookup corrects it shortly after typing stops,
  // the same recalc-token pattern PantryList uses so a stale response can't clobber
  // a newer one (or a category the user has since set manually).
  const classifyTokenRef = useRef(0);
  const classifyDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPendingClassify = () => {
    if (classifyDebounceRef.current) clearTimeout(classifyDebounceRef.current);
    classifyTokenRef.current++; // invalidate any in-flight lookup too
  };

  const classifyItemDebounced = (itemName: string) => {
    cancelPendingClassify();
    if (!itemName.trim()) return;
    // The static guess is already confident (matched a real keyword, not the "no
    // match" default) — skip the network/AI round trip entirely for the common case
    // and only spend it correcting genuine unknowns.
    if (classifyItem(itemName) !== "Other") return;
    const token = classifyTokenRef.current;
    classifyDebounceRef.current = setTimeout(async () => {
      const data = await fetchShelfLife(itemName);
      if (!data || token !== classifyTokenRef.current || categoryManuallySetRef.current) return;
      setCategory(PANTRY_TO_GROCERY[normalizeCategory(data.category, itemName)] ?? "Other");
    }, 500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const duplicate = checkPantryDuplicate(name.trim());
    if (duplicate) {
      const daysLeft = Math.ceil(
        (new Date(duplicate.expiration_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24) 
      );
      if (daysLeft > 3) {
        setPendingItem({ name: name.trim(), category });
        setDuplicateInfo({ name: duplicate.name, daysLeft });
        return;
      }
    }
    await doAdd(name.trim(), category);
  };

  const doAdd = async (itemName: string, itemCategory: string) => {
    // Without this, a classification still in flight for the item just submitted
    // could resolve after the form below resets and land on whatever the user has
    // since typed for the next item.
    cancelPendingClassify();
    setIsAdding(true);
    setPendingItem(null);
    setDuplicateInfo(null);
    await addGroceryItem({ name: itemName, category: itemCategory, quantity: 1, bought: false });
    setName("");
    setCategory("Other");
    setCategoryManuallySet(false);
    categoryManuallySetRef.current = false;
    setIsAdding(false);
  };

  const moveToPantry = async (id: string) => {
    setMovingIds(prev => new Set(prev).add(id));
    try {
      await markGroceryBought(id);
    } finally {
      setMovingIds(prev => { const next = new Set(prev); next.delete(id); return next; });
    }
  };

  const handleCheck = (id: string) => {
    if (autoAdd) moveToPantry(id);
    else setGroceryBought(id, true);
  };

  const addAllToPantry = async () => {
    for (const item of groceryItems.filter(i => i.bought)) {
      await moveToPantry(item.id);
    }
  };

  const clearCompleted = () => {
    groceryItems.filter(i => i.bought).forEach(i => removeGroceryItem(i.id));
  };

  const boughtCount = groceryItems.filter(i => i.bought).length;
  const totalCount = groceryItems.length;
  const progress = totalCount > 0 ? Math.round((boughtCount / totalCount) * 100) : 0;

  // Group pending (not bought) items by category
  const byCategory = useMemo(() => {
    return groceryItems
      .filter(i => !i.bought)
      .reduce<Record<string, typeof groceryItems>>((acc, item) => {
        const cat = item.category || "Other";
        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(item);
        return acc;
      }, {});
  }, [groceryItems]);

  const boughtItems = groceryItems.filter(i => i.bought);
  const categoryEntries = Object.entries(byCategory);

  // Split categories between left (first 2/3) and sidebar (last 1/3) — sidebar shows overflow
  const sidebarCategories = categoryEntries.slice(2);
  const mainCategories = categoryEntries.slice(0, 2);

  return (
    <div className="flex flex-col lg:flex-row gap-6 lg:items-start">

      {/* ── LEFT MAIN AREA ── */}
      <div className="flex-1 min-w-0 flex flex-col gap-5">

        {/* Add form */}
        <div className="rounded-2xl overflow-hidden" style={{ background: "#ffffff", border: "1px solid #e4e2de" }}>
          <div className="px-5 py-4" style={{ borderBottom: "1px solid #f5f3ef" }}>
            <h2
              className="font-bold text-base"
              style={{ fontFamily: "var(--font-plus-jakarta), sans-serif", color: "#003527", letterSpacing: "-0.01em" }}
            >
              Grocery List
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "#707974" }}>
              Add items you need to pick up, then check them off as you shop.
            </p>
            <AutoAddToggle on={autoAdd} onToggle={toggleAutoAdd} />
          </div>
          <div className="p-5 flex flex-col gap-3">
            <form onSubmit={handleSubmit} className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="text"
                value={name}
                onChange={e => {
                  setName(e.target.value);
                  if (!categoryManuallySet) {
                    setCategory(classifyItem(e.target.value));
                    classifyItemDebounced(e.target.value);
                  }
                }}
                placeholder="Add a new item to your list..."
                className="basis-full sm:basis-auto sm:flex-1 min-w-0 px-4 py-2.5 rounded-xl text-base sm:text-sm outline-none transition-all"
                style={{ background: "#f5f3ef", border: "1px solid #bfc9c3", color: "#1b1c1a" }}
                onFocus={e => (e.target.style.borderColor = "#2b6954")}
                onBlur={e => (e.target.style.borderColor = "#bfc9c3")}
              />
              <div
                className="flex-1 sm:flex-none min-w-0 flex items-center gap-1 px-3 rounded-xl"
                style={{ background: "#f5f3ef", border: "1px solid #bfc9c3" }}
              >
                <Tag className="w-3.5 h-3.5 flex-shrink-0" style={{ color: "#707974" }} />
                <select
                  value={category}
                  onChange={e => { setCategory(e.target.value); setCategoryManuallySet(true); categoryManuallySetRef.current = true; }}
                  className="flex-1 min-w-0 py-2.5 text-sm bg-transparent outline-none cursor-pointer pr-1"
                  style={{ color: "#404944" }}
                >
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <button
                type="submit"
                disabled={!name.trim() || isAdding}
                className="p-2.5 rounded-xl transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: "linear-gradient(135deg, #003527 0%, #064e3b 100%)", color: "#ffffff" }}
              >
                {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              </button>
            </form>

            {pendingItem && duplicateInfo && (
              <div className="rounded-xl px-4 py-3 text-sm" style={{ background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1e40af" }}>
                <div className="flex items-start gap-2 mb-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <p>You already have <strong>{duplicateInfo.name}</strong> in your pantry — expires in {duplicateInfo.daysLeft} days.</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => pendingItem && doAdd(pendingItem.name, pendingItem.category)}
                    className="px-3 py-1 rounded-lg text-xs font-semibold"
                    style={{ background: "#1d4ed8", color: "#ffffff" }}
                  >Add anyway</button>
                  <button
                    onClick={() => { cancelPendingClassify(); setPendingItem(null); setDuplicateInfo(null); setName(""); }}
                    className="px-3 py-1 rounded-lg text-xs font-semibold"
                    style={{ border: "1px solid #93c5fd", color: "#1e40af" }}
                  >Skip</button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Empty state */}
        {totalCount === 0 && (
          <div
            className="rounded-2xl flex flex-col items-center justify-center py-16 px-6 text-center"
            style={{ background: "#ffffff", border: "1px solid #e4e2de" }}
          >
            <Image src="/myplantry_logo1.png" alt="" width={110} height={110} className="mb-4 drop-shadow-md" aria-hidden="true" />
            <p className="font-semibold text-sm mb-1" style={{ color: "#1b1c1a" }}>Your list is empty</p>
            <p className="text-xs" style={{ color: "#707974" }}>Add items you need to pick up.</p>
          </div>
        )}

        {/* Main categories (first 2) */}
        {mainCategories.map(([cat, catItems]) => {
          const Icon = CATEGORY_ICON[cat] ?? Layers;
          const colors = CATEGORY_COLOR[cat] ?? { bg: "#f5f3ef", icon: "#404944" };
          return (
            <CategorySection
              key={cat}
              cat={cat}
              catItems={catItems}
              Icon={Icon}
              colors={colors}
              movingIds={movingIds}
              onCheck={handleCheck}
              onRemove={removeGroceryItem}
              editingId={editingId}
              onEdit={setEditingId}
              onSaveEdit={saveEdit}
            />
          );
        })}

        {/* Remaining categories (when no sidebar split) */}
        <div className="lg:hidden flex flex-col gap-5">
          {sidebarCategories.map(([cat, catItems]) => {
            const Icon = CATEGORY_ICON[cat] ?? Layers;
            const colors = CATEGORY_COLOR[cat] ?? { bg: "#f5f3ef", icon: "#404944" };
            return (
              <CategorySection
                key={cat}
                cat={cat}
                catItems={catItems}
                Icon={Icon}
                colors={colors}
                movingIds={movingIds}
                onCheck={handleCheck}
                onRemove={removeGroceryItem}
                editingId={editingId}
                onEdit={setEditingId}
                onSaveEdit={saveEdit}
              />
            );
          })}
        </div>

        {/* Bought / completed on mobile */}
        {boughtItems.length > 0 && (
          <div className="lg:hidden">
            <BoughtSection boughtItems={boughtItems} movingIds={movingIds} onRemove={removeGroceryItem} onUncheck={id => setGroceryBought(id, false)} onAddToPantry={moveToPantry} onAddAll={addAllToPantry} editingId={editingId} onEdit={setEditingId} onSaveEdit={saveEdit} />
          </div>
        )}
      </div>

      {/* ── RIGHT SIDEBAR ── */}
      <div className="w-full lg:w-72 xl:w-80 flex-shrink-0 flex flex-col gap-4 lg:sticky lg:top-6">

        {/* Progress card */}
        {totalCount > 0 && (
          <div className="rounded-2xl p-5" style={{ background: "#ffffff", border: "1px solid #e4e2de" }}>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: "#707974" }}>
              Shopping Progress
            </p>
            <div className="flex items-end gap-2 mb-3">
              <span
                className="text-4xl font-extrabold leading-none"
                style={{ fontFamily: "var(--font-plus-jakarta), sans-serif", color: "#003527", letterSpacing: "-0.03em" }}
              >
                {boughtCount}
              </span>
              <span className="text-sm pb-1" style={{ color: "#707974" }}>of {totalCount} items</span>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden mb-3" style={{ background: "#e4e2de" }}>
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${progress}%`, background: "linear-gradient(90deg, #003527, #2b6954)" }}
              />
            </div>
            <div className="flex gap-2">
              {boughtCount > 0 && (
                <button
                  onClick={clearCompleted}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all hover:opacity-80"
                  style={{ background: "#f5f3ef", color: "#404944", border: "1px solid #e4e2de" }}
                >
                  Clear Completed
                </button>
              )}
              <div
                className="flex-1 py-2 rounded-xl text-xs font-semibold text-center"
                style={{ background: "linear-gradient(135deg, #003527 0%, #064e3b 100%)", color: "#ffffff" }}
              >
                {progress}% done
              </div>
            </div>
          </div>
        )}

        {/* Sidebar categories (overflow) */}
        <div className="hidden lg:flex flex-col gap-4">
          {sidebarCategories.map(([cat, catItems]) => {
            const Icon = CATEGORY_ICON[cat] ?? Layers;
            const colors = CATEGORY_COLOR[cat] ?? { bg: "#f5f3ef", icon: "#404944" };
            return (
              <CategorySection
                key={cat}
                cat={cat}
                catItems={catItems}
                Icon={Icon}
                colors={colors}
                movingIds={movingIds}
                onCheck={handleCheck}
                onRemove={removeGroceryItem}
                editingId={editingId}
                onEdit={setEditingId}
                onSaveEdit={saveEdit}
              />
            );
          })}
        </div>

        {/* Completed items */}
        {boughtItems.length > 0 && (
          <div className="hidden lg:block">
            <BoughtSection boughtItems={boughtItems} movingIds={movingIds} onRemove={removeGroceryItem} onUncheck={id => setGroceryBought(id, false)} onAddToPantry={moveToPantry} onAddAll={addAllToPantry} editingId={editingId} onEdit={setEditingId} onSaveEdit={saveEdit} />
          </div>
        )}

        {/* Tip card */}
        <div
          className="rounded-2xl px-5 py-4 relative overflow-hidden"
          style={{ background: "linear-gradient(135deg, #003527 0%, #064e3b 100%)" }}
        >
          <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(ellipse at top right, rgba(149,211,186,0.12) 0%, transparent 60%)" }} />
          <div className="relative">
            <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: "rgba(149,211,186,0.8)" }}>
              Shopping Tip
            </p>
            <p className="text-sm text-white leading-relaxed">
              Group your items by store section to save time — produce, dairy, then dry goods.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ──

function CategorySection({
  cat, catItems, Icon, colors, movingIds, onCheck, onRemove, editingId, onEdit, onSaveEdit,
}: {
  cat: string;
  catItems: ReturnType<typeof usePantry>["groceryItems"];
  Icon: React.ElementType;
  colors: { bg: string; icon: string };
  movingIds: Set<string>;
  onCheck: (id: string) => void;
  onRemove: (id: string) => void;
  editingId: string | null;
  onEdit: (id: string | null) => void;
  onSaveEdit: (id: string, updates: GroceryEdit) => void;
}) {
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: "#ffffff", border: "1px solid #e4e2de" }}>
      {/* Section header */}
      <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: "1px solid #f5f3ef" }}>
        <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: colors.bg }}>
          <Icon className="w-4 h-4" style={{ color: colors.icon }} />
        </div>
        <span
          className="font-semibold text-sm flex-1"
          style={{ fontFamily: "var(--font-plus-jakarta), sans-serif", color: "#003527" }}
        >
          {cat}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "#bfc9c3" }}>
          {catItems.length} {catItems.length === 1 ? "item" : "items"}
        </span>
      </div>

      {/* Items */}
      <div className="flex flex-col">
        {catItems.map((item, idx) => (
          <div
            key={item.id}
            className="group flex items-center gap-3 px-5 py-3.5 transition-colors"
            style={{ borderBottom: idx < catItems.length - 1 ? "1px solid #f5f3ef" : "none" }}
          >
            {editingId === item.id ? (
              <EditGroceryItem item={item} onSave={updates => onSaveEdit(item.id, updates)} onCancel={() => onEdit(null)} />
            ) : movingIds.has(item.id) ? (
              <div className="flex items-center gap-2 flex-1">
                <Loader2 className="w-4 h-4 animate-spin" style={{ color: "#2b6954" }} />
                <span className="text-sm italic" style={{ color: "#707974" }}>Moving to pantry...</span>
              </div>
            ) : (
              <>
                {/* Custom checkbox */}
                <button
                  onClick={() => onCheck(item.id)}
                  className="w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all"
                  style={{ borderColor: "#bfc9c3" }}
                  aria-label={`Mark ${item.name} as bought`}
                />
                <button
                  type="button"
                  onClick={() => onEdit(item.id)}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left"
                  aria-label={`Edit ${item.name}`}
                >
                  <span
                    className="min-w-0 truncate text-sm font-medium capitalize"
                    style={{ color: "#1b1c1a", fontFamily: "var(--font-plus-jakarta), sans-serif" }}
                  >
                    {item.name}
                  </span>
                  <QuantityBadge quantity={item.quantity} />
                </button>
                <button
                  onClick={() => onEdit(item.id)}
                  className="p-1.5 rounded-lg text-[#bfc9c3] hover:text-[#003527] hover:bg-[#f5f3ef] lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 transition-all"
                  aria-label={`Edit ${item.name} details`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onRemove(item.id)}
                  className="p-1.5 rounded-lg lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 transition-all"
                  style={{ color: "#bfc9c3" }}
                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = "#ef4444"; (e.currentTarget as HTMLButtonElement).style.background = "#fef2f2"; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = "#bfc9c3"; (e.currentTarget as HTMLButtonElement).style.background = "transparent"; }}
                  aria-label={`Remove ${item.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function AutoAddToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className="mt-3 -mx-3 w-[calc(100%+1.5rem)] flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[#f5f3ef] focus:outline-none focus:ring-2 focus:ring-[#2b6954]/30"
    >
      <span
        className={`relative w-9 h-5 rounded-full flex-shrink-0 transition-colors ${on ? "bg-[#2b6954]" : "bg-[#bfc9c3]"}`}
        aria-hidden="true"
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${on ? "translate-x-4" : ""}`}
        />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-[#003527]">Auto-add to pantry</span>
        <span className="block text-xs text-[#707974]">
          {on
            ? "Checked items go straight into your pantry."
            : "Checked items wait in your cart. Add them to the pantry when you're ready."}
        </span>
      </span>
    </button>
  );
}

function BoughtSection({
  boughtItems, movingIds, onRemove, onUncheck, onAddToPantry, onAddAll, editingId, onEdit, onSaveEdit,
}: {
  boughtItems: ReturnType<typeof usePantry>["groceryItems"];
  movingIds: Set<string>;
  onRemove: (id: string) => void;
  onUncheck: (id: string) => void;
  onAddToPantry: (id: string) => void;
  onAddAll: () => void;
  editingId: string | null;
  onEdit: (id: string | null) => void;
  onSaveEdit: (id: string, updates: GroceryEdit) => void;
}) {
  const anyMoving = boughtItems.some(i => movingIds.has(i.id));
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: "#f5f3ef", border: "1px solid #e4e2de" }}>
      <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: "1px solid #e4e2de" }}>
        <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "#cce6d9" }}>
          <CheckCircle2 className="w-4 h-4" style={{ color: "#003527" }} />
        </div>
        <span className="font-semibold text-sm flex-1" style={{ color: "#707974" }}>In Cart</span>
        <button
          onClick={onAddAll}
          disabled={anyMoving}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#003527] text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
        >
          <PackagePlus className="w-3.5 h-3.5" />
          Add all to pantry
        </button>
      </div>
      <div className="flex flex-col">
        {boughtItems.map((item, idx) => (
          <div
            key={item.id}
            className="group flex items-center gap-3 px-5 py-3"
            style={{ borderBottom: idx < boughtItems.length - 1 ? "1px solid #e4e2de" : "none" }}
          >
            {editingId === item.id ? (
              <EditGroceryItem item={item} onSave={updates => onSaveEdit(item.id, updates)} onCancel={() => onEdit(null)} />
            ) : movingIds.has(item.id) ? (
              <div className="flex items-center gap-2 flex-1 py-1">
                <Loader2 className="w-4 h-4 animate-spin" style={{ color: "#2b6954" }} />
                <span className="text-sm italic" style={{ color: "#707974" }}>Moving to pantry...</span>
              </div>
            ) : (
              <>
                <button
                  onClick={() => onUncheck(item.id)}
                  className="flex-shrink-0 rounded-full"
                  aria-label={`Uncheck ${item.name}`}
                >
                  <CheckCircle2 className="w-5 h-5" style={{ color: "#2b6954" }} />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(item.id)}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left"
                  aria-label={`Edit ${item.name}`}
                >
                  <span className="min-w-0 text-sm capitalize line-through truncate" style={{ color: "#8a938e" }}>
                    {item.name}
                  </span>
                  <QuantityBadge quantity={item.quantity} />
                </button>
                <button
                  onClick={() => onAddToPantry(item.id)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#003527] bg-white border border-[#e4e2de] hover:border-[#2b6954]/40 transition-colors"
                  aria-label={`Add ${item.name} to pantry`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Pantry
                </button>
                <button
                  onClick={() => onRemove(item.id)}
                  className="p-1.5 rounded-lg text-[#bfc9c3] hover:text-red-500 hover:bg-red-50 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 transition-all"
                  aria-label={`Remove ${item.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

type GroceryEdit = { name: string; category: string; quantity: number };

function QuantityBadge({ quantity }: { quantity: number }) {
  if (!quantity || quantity <= 1) return null;
  return (
    <span className="flex-shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#cce6d9] text-[#003527]">
      ×{quantity}
    </span>
  );
}

// Inline editor that replaces a row while it's open. Enter saves, Escape cancels.
function EditGroceryItem({
  item, onSave, onCancel,
}: {
  item: ReturnType<typeof usePantry>["groceryItems"][number];
  onSave: (updates: GroceryEdit) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity > 0 ? item.quantity : 1);
  // Older rows may carry a category outside today's list; keep it selectable.
  const categories = CATEGORIES.includes(item.category) ? CATEGORIES : [...CATEGORIES, item.category || "Other"];
  const [category, setCategory] = useState(item.category || "Other");
  // The In Cart list renders twice (phone and desktop layouts), so ids must be per-instance.
  const uid = useId();

  const save = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    onSave({ name: name.trim(), category, quantity });
  };

  const fieldClass = "rounded-xl border border-[#bfc9c3] bg-[#f5f3ef] text-[#1b1c1a] outline-none focus:border-[#2b6954] focus:ring-2 focus:ring-[#2b6954]/20 transition-colors";

  return (
    <form
      onSubmit={save}
      onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); onCancel(); } }}
      className="flex-1 min-w-0 flex flex-col gap-2 py-0.5"
      aria-label={`Edit ${item.name}`}
    >
      <label className="sr-only" htmlFor={`grocery-name-${uid}`}>Item name</label>
      <input
        id={`grocery-name-${uid}`}
        type="text"
        value={name}
        onChange={e => setName(e.target.value)}
        autoFocus
        className={`${fieldClass} w-full px-3 py-2 text-base sm:text-sm`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className={`${fieldClass} flex items-center`} role="group" aria-label="Quantity">
          <button
            type="button"
            onClick={() => setQuantity(q => Math.max(1, q - 1))}
            disabled={quantity <= 1}
            className="p-2 text-[#404944] disabled:opacity-30"
            aria-label="Less"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity(q => q + 1)}
            className="p-2 text-[#404944]"
            aria-label="More"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className={`${fieldClass} flex-1 min-w-[8rem] flex items-center gap-1 px-3`}>
          <Tag className="w-3.5 h-3.5 flex-shrink-0 text-[#707974]" />
          <label className="sr-only" htmlFor={`grocery-category-${uid}`}>Category</label>
          <select
            id={`grocery-category-${uid}`}
            value={category}
            onChange={e => setCategory(e.target.value)}
            className="flex-1 min-w-0 py-2 text-sm bg-transparent outline-none cursor-pointer text-[#404944]"
          >
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-[#404944] bg-white border border-[#e4e2de] hover:bg-[#f5f3ef] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-[#003527] hover:opacity-90 active:scale-[0.98] disabled:opacity-40 transition-all"
          >
            <Check className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
      </div>
    </form>
  );
}
