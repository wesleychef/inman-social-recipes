/** What the recipe list shows for each recipe, worked out on the server. */

import { calculateNutrition, type AllergenSummary, summarizeAllergens } from "@/domain/nutrition";
import { sortByName } from "@/domain/products";
import { costPerServing, foodCostPercent, type RecipeCost } from "@/domain/recipe-costing";
import { recipeSearchText } from "@/domain/recipes";
import { normalizeText } from "@/domain/text";
import type { Kitchen, Recipe } from "@/domain/types";

export interface RecipeListItem extends Pick<
  Recipe,
  "id" | "name" | "kind" | "category" | "batchUnit" | "isSample"
> {
  /** Already normalized, so searching while typing stays fast. */
  searchText: string;
  allergens: AllergenSummary;
  /** Null in cook view, so prices never reach a cook's device. */
  cost: (RecipeCost & { foodCostPercent: number | null }) | null;
}

export function toRecipeListItems(
  kitchen: Kitchen,
  { includeCosts }: { includeCosts: boolean },
): RecipeListItem[] {
  return sortByName(Object.values(kitchen.recipes)).map((recipe) => {
    const cost = costPerServing(kitchen, recipe);
    return {
      id: recipe.id,
      name: recipe.name,
      kind: recipe.kind,
      category: recipe.category,
      batchUnit: recipe.batchUnit,
      isSample: recipe.isSample,
      searchText: normalizeText(recipeSearchText(kitchen, recipe)),
      allergens: summarizeAllergens(recipe, calculateNutrition(kitchen, recipe)),
      cost: includeCosts
        ? { ...cost, foodCostPercent: foodCostPercent(cost, recipe.menuPrice) }
        : null,
    };
  });
}
