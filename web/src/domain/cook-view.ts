/** What cooks may see: recipes and amounts, without what anything costs. */

import type { Kitchen, Recipe, RecipeIngredient } from "./types";

/** Removes every price, so none are sent to a device in cook view. */
export function hidePrices(kitchen: Kitchen): Kitchen {
  return {
    ...kitchen,
    products: mapValues(kitchen.products, (product) => ({ ...product, offers: [] })),
    recipes: mapValues(kitchen.recipes, hideRecipePrices),
  };
}

function hideRecipePrices(recipe: Recipe): Recipe {
  return {
    ...recipe,
    menuPrice: null,
    targetFoodCostPercent: null,
    ingredients: recipe.ingredients.map(hideIngredientPrice),
  };
}

function hideIngredientPrice(ingredient: RecipeIngredient): RecipeIngredient {
  const { item } = ingredient;
  if (item.type !== "recipeOnly") return ingredient;
  return { ...ingredient, item: { ...item, pricing: { ...item.pricing, price: 0 } } };
}

function mapValues<T, U>(record: Record<string, T>, transform: (value: T) => U): Record<string, U> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, transform(value)]));
}
