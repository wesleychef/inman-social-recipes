/** What the nutrition list shows for each recipe, worked out on the server. */

import {
  type AllergenSummary,
  calculateNutrition,
  formatNutrient,
  servingFor,
  summarizeAllergens,
} from "@/domain/nutrition";
import { sortByName } from "@/domain/products";
import { recipeSearchText } from "@/domain/recipes";
import { normalizeText } from "@/domain/text";
import type { Kitchen, NutrientAmounts, Recipe } from "@/domain/types";

export interface NutritionListItem extends Pick<Recipe, "id" | "name" | "kind" | "category"> {
  searchText: string;
  /** "948+ cal". The plus means some ingredients aren't counted yet. */
  calories: string;
  /** "Fat 53 g, carbs 58 g, protein 59 g" */
  macros: string;
  serving: string;
  allergens: AllergenSummary;
}

export function toNutritionListItems(kitchen: Kitchen): NutritionListItem[] {
  return sortByName(Object.values(kitchen.recipes)).map((recipe) => {
    const nutrition = calculateNutrition(kitchen, recipe);
    const { batchFraction, label } = servingFor(recipe);
    const perServing = (key: keyof NutrientAmounts, unit: "" | "g") =>
      formatNutrient(nutrition.totals[key] * batchFraction, unit);
    const isIncomplete = nutrition.notCounted.length > 0;

    return {
      id: recipe.id,
      name: recipe.name,
      kind: recipe.kind,
      category: recipe.category,
      searchText: normalizeText(recipeSearchText(kitchen, recipe)),
      calories: `${perServing("calories", "")}${isIncomplete ? "+" : ""} cal`,
      macros: `Fat ${perServing("fat", "g")}, carbs ${perServing("carbs", "g")}, protein ${perServing("protein", "g")}`,
      serving: `per ${label}`,
      allergens: summarizeAllergens(recipe, nutrition),
    };
  });
}
