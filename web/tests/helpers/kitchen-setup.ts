/** Puts a small kitchen in the test database, and reads it back. */

import type { Kitchen, Product, Recipe } from "@/domain/types";
import type { RecipeInput } from "@/features/recipes/recipe-input";
import type { ActionResult } from "@/lib/action-result";
import { db } from "@/server/db/client";
import { fetchKitchen } from "@/server/kitchen";
import { writeProduct } from "@/server/repositories/products";
import { writeRecipes } from "@/server/repositories/recipes";

import { buildOffer, buildProduct, buildRecipe, productLine, subRecipeLine } from "./build-kitchen";

export const testProducts: Product[] = [
  buildProduct({
    id: "tomatoes",
    name: "Tomatoes",
    offers: [buildOffer({ id: "tomato-offer", packQuantity: 10, price: 20 })],
  }),
  buildProduct({
    id: "pasta",
    name: "Pasta",
    offers: [buildOffer({ id: "pasta-offer", packQuantity: 20, price: 30 })],
  }),
];

export const testRecipes: Recipe[] = [
  buildRecipe({
    id: "marinara",
    name: "Marinara",
    kind: "sub",
    category: "Sauces",
    batchQuantity: 4,
    batchUnit: "qt",
    ingredients: [productLine("tomatoes", 8, "lb")],
  }),
  buildRecipe({
    id: "spaghetti",
    name: "Spaghetti",
    category: "Pasta",
    menuPrice: 18,
    ingredients: [productLine("pasta", 4, "oz"), subRecipeLine("marinara", 1, "cup")],
  }),
];

export async function seedTestKitchen(): Promise<void> {
  await db.transaction(async (transaction) => {
    for (const product of testProducts) await writeProduct(transaction, product);
    await writeRecipes(transaction, testRecipes);
  });
}

export function readKitchen(): Promise<Kitchen> {
  return fetchKitchen(db);
}

export function toRecipeInput(recipe: Recipe, changes: Partial<RecipeInput> = {}): RecipeInput {
  const { id: _id, isOnMenu: _isOnMenu, isSample: _isSample, ...input } = recipe;
  return { ...input, ...changes };
}

/** Unwraps a result, failing the test with the app's own message if it didn't work. */
export async function succeed<Data>(action: Promise<ActionResult<Data>>): Promise<Data> {
  const result = await action;
  if (!result.ok) throw new Error(`Expected success, got: ${result.error}`);
  return result.data;
}

export async function failWith(action: Promise<ActionResult<unknown>>): Promise<string> {
  const result = await action;
  if (result.ok) throw new Error("Expected this to fail");
  return result.error;
}
