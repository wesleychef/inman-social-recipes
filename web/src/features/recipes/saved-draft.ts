/** Keeps an unfinished new recipe on this device, so a closed tab doesn't lose it. */

import type { Kitchen } from "@/domain/types";

import { isBlankIngredient, type RecipeDraft } from "./recipe-draft";

const STORAGE_KEY = "unfinished-recipe";

export function saveDraft(draft: RecipeDraft): void {
  const hasContent = draft.name.trim() !== "" || !draft.ingredients.every(isBlankIngredient);
  try {
    if (hasContent) localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private windows can refuse storage. The recipe still works, it just isn't kept.
  }
}

/** Reads the saved draft, leaving out ingredients that have been deleted since. */
export function loadDraft(kitchen: Kitchen): RecipeDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as RecipeDraft | null;
    if (!draft || !Array.isArray(draft.ingredients)) return null;
    const ingredients = draft.ingredients.filter(({ item }) => {
      if (item?.type === "product") return item.productId in kitchen.products;
      if (item?.type === "subRecipe") return item.recipeId in kitchen.recipes;
      return true;
    });
    return { ...draft, ingredients };
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored, so there is nothing to clear.
  }
}
