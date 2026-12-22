export interface Ingredient {
  id: string;
  name: string;
  category: string;
  default_shelf_life: number;
}

export interface PantryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  amount?: string;
  opened: boolean;
  expiration_date: string; // ISO date string
  location: "fridge" | "pantry" | "freezer";
  // Who added it; only shown when a pantry is shared by more than one person.
  added_by_name?: string;
}

export interface GroceryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  bought: boolean;
}

export interface Recipe {
  id: string;
  title: string;
  ingredients: string[];
  instructions: string[];
  generated_by_ai: boolean;
  match_percentage?: number;
}

export interface SavedRecipe {
  id: string;
  title: string;
  ingredients: string[];
  instructions: string[];
  match_percentage?: number;
  cooked_count?: number;
  last_cooked_at?: string | null;
  rating?: number | null; // 1 to 5
  created_at: string;
}

export type CookedUpdate = Partial<Pick<SavedRecipe, "cooked_count" | "last_cooked_at" | "rating">>;
