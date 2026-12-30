"use server";

import { recipeContains } from "@/domain/recipes";
import type { Kitchen } from "@/domain/types";
import type { ActionResult } from "@/lib/action-result";
import { fetchKitchen } from "@/server/kitchen";
import { runKitchenAction } from "@/server/kitchen-action";
import { deleteProducts } from "@/server/repositories/products";
import { deleteRecipes } from "@/server/repositories/recipes";

/** Deletes the demo recipes and products, except any that your own recipes use. */
export async function removeSamples(): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const { recipeIds, productIds } = findRemovableSamples(await fetchKitchen(transaction));
    await deleteRecipes(transaction, recipeIds);
    await deleteProducts(transaction, productIds);
    return { message: "Samples removed", data: undefined };
  });
}

function findRemovableSamples(kitchen: Kitchen): { recipeIds: string[]; productIds: string[] } {
  const recipes = Object.values(kitchen.recipes);
  const ownRecipes = recipes.filter((recipe) => !recipe.isSample);
  const isNeeded = (recipeId: string) =>
    ownRecipes.some((own) => own.id === recipeId || recipeContains(kitchen, own.id, recipeId));

  const keptRecipes = recipes.filter((recipe) => isNeeded(recipe.id));
  const keptProductIds = new Set(
    keptRecipes.flatMap((recipe) =>
      recipe.ingredients.flatMap(({ item }) => (item.type === "product" ? [item.productId] : [])),
    ),
  );
  return {
    recipeIds: recipes.filter((recipe) => !isNeeded(recipe.id)).map((recipe) => recipe.id),
    productIds: Object.values(kitchen.products)
      .filter((product) => product.isSample && !keptProductIds.has(product.id))
      .map((product) => product.id),
  };
}
