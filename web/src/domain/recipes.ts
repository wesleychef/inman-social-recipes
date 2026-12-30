/** Facts about recipes that don't involve money: kinds, sections and what uses what. */

import type { Kitchen, Recipe, RecipeIngredient, RecipeKind } from "./types";

export const RECIPE_KIND_LABELS: Record<RecipeKind, string> = {
  plate: "Inman recipe",
  sub: "Sub recipe",
};

/** Menu sections that always show, even while empty. */
export const CORE_PLATE_SECTIONS = ["Apps", "Pasta", "Pizza", "Sides", "Desserts"];
const EXTRA_PLATE_SECTIONS = ["Salads", "Soups", "Mains", "Brunch"];

export const RECIPE_SECTIONS: Record<RecipeKind, string[]> = {
  plate: [...CORE_PLATE_SECTIONS, ...EXTRA_PLATE_SECTIONS],
  sub: [
    "Vinaigrettes",
    "Sauces",
    "Stocks and soups",
    "Sides",
    "Breads",
    "Proteins",
    "Garnishes",
    "Pastry",
  ],
};

export const MISSING_PRODUCT_NAME = "Missing product";

/**
 * Sub recipes can contain sub recipes. This stops a calculation from running forever
 * if bad data ever makes two recipes contain each other.
 */
export const MAX_RECIPE_DEPTH = 12;

export function isPlate(recipe: Pick<Recipe, "kind">): boolean {
  return recipe.kind === "plate";
}

export function isServedOnMenu(recipe: Pick<Recipe, "kind" | "isOnMenu">): boolean {
  return isPlate(recipe) && recipe.isOnMenu;
}

export function ingredientName(kitchen: Kitchen, ingredient: RecipeIngredient): string {
  const { item } = ingredient;
  switch (item.type) {
    case "product":
      return kitchen.products[item.productId]?.name ?? MISSING_PRODUCT_NAME;
    case "subRecipe":
      return kitchen.recipes[item.recipeId]?.name ?? "Missing sub recipe";
    case "recipeOnly":
    case "unpriced":
      return item.name;
  }
}

function subRecipeIds(recipe: Recipe): string[] {
  return recipe.ingredients.flatMap(({ item }) =>
    item.type === "subRecipe" ? [item.recipeId] : [],
  );
}

/** True when a recipe contains another one, directly or through its sub recipes. */
export function recipeContains(
  kitchen: Kitchen,
  recipeId: string,
  targetId: string,
  depth = 0,
): boolean {
  const recipe = kitchen.recipes[recipeId];
  if (!recipe || depth >= MAX_RECIPE_DEPTH) return false;
  return subRecipeIds(recipe).some(
    (id) => id === targetId || recipeContains(kitchen, id, targetId, depth + 1),
  );
}

/** Adding `subRecipeId` to `recipeId` must not create a loop, and plates can't be sub recipes. */
export function canUseAsSubRecipe(
  kitchen: Kitchen,
  subRecipeId: string,
  recipeId: string | null,
): boolean {
  const candidate = kitchen.recipes[subRecipeId];
  if (!candidate || isPlate(candidate)) return false;
  if (recipeId === null) return true;
  return subRecipeId !== recipeId && !recipeContains(kitchen, subRecipeId, recipeId);
}

export function countPlatesUsing(kitchen: Kitchen, recipeId: string): number {
  return Object.values(kitchen.recipes).filter(
    (recipe) => isPlate(recipe) && recipeContains(kitchen, recipe.id, recipeId),
  ).length;
}

/** Everything a recipe search should match: its name, section and ingredients. */
export function recipeSearchText(kitchen: Kitchen, recipe: Recipe): string {
  const ingredientNames = recipe.ingredients.map((ingredient) =>
    ingredientName(kitchen, ingredient),
  );
  return [recipe.name, recipe.category, ...ingredientNames].join(" ");
}

/**
 * The part of the kitchen that one recipe depends on: itself, its sub recipes and their
 * products. Sending only this to the browser keeps the recipe page light.
 */
export function kitchenForRecipe(kitchen: Kitchen, recipeId: string): Kitchen {
  const recipes: Kitchen["recipes"] = {};
  const products: Kitchen["products"] = {};
  const nutrition: Kitchen["nutrition"] = {};

  const collect = (id: string) => {
    const recipe = kitchen.recipes[id];
    if (!recipe || recipes[id]) return;
    recipes[id] = recipe;
    for (const { item } of recipe.ingredients) {
      if (item.type === "subRecipe") collect(item.recipeId);
      if (item.type !== "product") continue;
      const { productId } = item;
      if (kitchen.products[productId]) products[productId] = kitchen.products[productId];
      if (kitchen.nutrition[productId]) nutrition[productId] = kitchen.nutrition[productId];
    }
  };
  collect(recipeId);
  return { ...kitchen, recipes, products, nutrition };
}

/** "1. Dice" or "1) Dice" or "1 Dice" */
function numberedStepPattern(stepNumber: number): RegExp {
  return new RegExp(`^\\s*${stepNumber}(\\s*[.):-]\\s*|\\s+)(.+)$`);
}

/**
 * The page numbers the steps itself, so numbers typed by hand are dropped. Only when every
 * step is numbered in order, so a step like "2 eggs go in last" is left alone.
 */
export function removeTypedStepNumbers(steps: string[]): string[] {
  const matches = steps.map((step, index) => step.match(numberedStepPattern(index + 1)));
  const everyStepIsNumbered = matches.every((match) => match !== null);
  if (!everyStepIsNumbered) return steps;

  const isSingleStep = matches.length === 1;
  const firstSeparator = matches[0]?.[1] ?? "";
  if (isSingleStep && !/[.):-]/.test(firstSeparator)) return steps;
  return matches.map((match) => match[2]);
}
