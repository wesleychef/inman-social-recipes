/** Loads everything the calculations need, in the shape `src/domain` works with. */

import { cache } from "react";

import type { Kitchen } from "@/domain/types";

import { db, type DatabaseSession } from "./db/client";
import { fetchProducts } from "./repositories/products";
import { fetchRecipes } from "./repositories/recipes";
import { fetchNutritionFacts, fetchYieldFoods } from "./repositories/reference-data";
import { fetchSettings } from "./repositories/settings";

/**
 * A recipe's cost can depend on any product and any sub recipe, so the kitchen is loaded
 * whole. One restaurant has a few hundred of each, which keeps this small and fast.
 *
 * The queries run one after another because a transaction has a single connection.
 */
export async function fetchKitchen(session: DatabaseSession): Promise<Kitchen> {
  const recipes = await fetchRecipes(session);
  const products = await fetchProducts(session);
  const nutrition = await fetchNutritionFacts(session);
  const yieldFoods = await fetchYieldFoods(session);
  const settings = await fetchSettings(session);
  const trimYields = yieldFoods.flatMap((food) => food.yields);

  return {
    recipes: indexBy(recipes, (recipe) => recipe.id),
    products: indexBy(products, (product) => product.id),
    nutrition: indexBy(nutrition, (facts) => facts.productId),
    yieldFoods,
    trimYields: indexBy(trimYields, (trimYield) => trimYield.id),
    settings,
  };
}

function indexBy<T>(items: T[], idOf: (item: T) => string): Record<string, T> {
  return Object.fromEntries(items.map((item) => [idOf(item), item]));
}

/** For pages. Loads once per request, however many components ask for it. */
export const getKitchen = cache(() => fetchKitchen(db));
