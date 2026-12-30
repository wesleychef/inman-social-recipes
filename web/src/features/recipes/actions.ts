"use server";

/** Every change to recipes: saving, pricing, yields, deleting and bringing back. */

import { z } from "zod";

import { formatMoney, formatPercent } from "@/domain/format";
import { isPlate, MISSING_PRODUCT_NAME, recipeContains } from "@/domain/recipes";
import { createReadableId, joinNames } from "@/domain/text";
import { resolveTrimYield } from "@/domain/trim-yields";
import type { Kitchen, Recipe, RecipeIngredient } from "@/domain/types";
import type { ActionResult } from "@/lib/action-result";
import type { Transaction } from "@/server/db/client";
import { UserFacingError } from "@/server/errors";
import { parseInput, runKitchenAction } from "@/server/kitchen-action";
import { fetchKitchen } from "@/server/kitchen";
import { fetchProducts, setProductArchived } from "@/server/repositories/products";
import {
  changeRecipe,
  deleteRecipe as moveRecipeToTrash,
  emptyRecipeHistory,
  fetchRecipe,
  fetchRecipeHistory,
  type RecipeHistoryEntry,
  removeHistoryEntries,
  writeRecipe,
  writeRecipes,
} from "@/server/repositories/recipes";
import { fetchSettings, saveTargetFoodCost } from "@/server/repositories/settings";

import {
  menuPriceSchema,
  type RecipeInput,
  recipeInputSchema,
  targetPercentSchema,
  trimYieldSchema,
} from "./recipe-input";

const recipeIdSchema = z.string().min(1);

/** Adds a recipe, or replaces one when given its id. */
export async function saveRecipe(
  input: RecipeInput,
  recipeId: string | null,
): Promise<ActionResult<{ recipe: Recipe }>> {
  return runKitchenAction(async (transaction) => {
    const values = parseInput(recipeInputSchema, input);
    const kitchen = await fetchKitchen(transaction);
    const existing = recipeId ? await fetchRecipe(transaction, recipeId) : null;

    const recipe: Recipe = {
      ...values,
      id: recipeId ?? createReadableId(values.name),
      isOnMenu: existing?.isOnMenu ?? true,
      isSample: false,
      ...batchFor(values),
      targetFoodCostPercent: values.kind === "plate" ? values.targetFoodCostPercent : null,
    };
    assertRecipeIsValid(kitchen, recipe);

    if (existing) await changeRecipe(transaction, existing, recipe);
    else await writeRecipe(transaction, recipe);

    // The first target anyone sets becomes the house target.
    if (recipe.targetFoodCostPercent && !kitchen.settings.targetFoodCostPercent) {
      await saveTargetFoodCost(transaction, recipe.targetFoodCostPercent);
    }
    const message = isPlate(recipe) ? "Recipe saved" : "Sub recipe saved";
    return { message, data: { recipe } };
  });
}

/** A plate's batch is simply how many plates it makes. Sub recipes don't have portions. */
function batchFor(
  values: RecipeInput,
): Pick<Recipe, "batchQuantity" | "batchUnit" | "portions" | "menuPrice"> {
  const { batchQuantity, batchUnit, portions, menuPrice } = values;
  return values.kind === "plate"
    ? { batchQuantity: portions, batchUnit: "ea", portions, menuPrice }
    : { batchQuantity, batchUnit, portions: 1, menuPrice: null };
}

function assertRecipeIsValid(kitchen: Kitchen, recipe: Recipe): void {
  const isUsedAsSubRecipe = Object.values(kitchen.recipes).some((other) =>
    other.ingredients.some(({ item }) => item.type === "subRecipe" && item.recipeId === recipe.id),
  );
  if (isPlate(recipe) && isUsedAsSubRecipe) {
    throw new UserFacingError(
      "Other recipes use this as a sub recipe, so it can’t become a plate.",
    );
  }

  for (const { item } of recipe.ingredients) {
    if (item.type === "product" && !kitchen.products[item.productId]) {
      throw new UserFacingError("One ingredient is no longer in inventory. Pick it again.");
    }
    if (item.type !== "subRecipe") continue;
    if (!kitchen.recipes[item.recipeId]) {
      throw new UserFacingError("One sub recipe was deleted. Pick it again.");
    }
    const makesALoop =
      item.recipeId === recipe.id || recipeContains(kitchen, item.recipeId, recipe.id);
    if (makesALoop) throw new UserFacingError("A recipe can’t be an ingredient of itself.");
  }
}

export async function deleteRecipe(recipeId: string): Promise<ActionResult<{ historyId: string }>> {
  return runKitchenAction(async (transaction) => {
    const kitchen = await fetchKitchen(transaction);
    const recipe = await fetchRecipe(transaction, parseInput(recipeIdSchema, recipeId));
    const users = Object.values(kitchen.recipes).filter((other) =>
      other.ingredients.some(
        ({ item }) => item.type === "subRecipe" && item.recipeId === recipe.id,
      ),
    );
    if (users.length > 0) {
      const names = joinNames(users.map((user) => user.name));
      throw new UserFacingError(`It’s an ingredient in ${names}. Take it out of there first.`);
    }
    const historyId = await moveRecipeToTrash(transaction, recipe.id);
    return { message: `${recipe.name} moved to Trash`, data: { historyId } };
  });
}

// ---------------------------------------------------------------------------
// One-tap changes from the recipe page
// ---------------------------------------------------------------------------

/** Loads a recipe, applies a small change and saves it as a quick edit. */
async function quickEditRecipe(
  transaction: Transaction,
  recipeId: string,
  change: (recipe: Recipe) => Recipe,
): Promise<Recipe> {
  const before = await fetchRecipe(transaction, parseInput(recipeIdSchema, recipeId));
  const after = change(before);
  await changeRecipe(transaction, before, after, { isQuickEdit: true });
  return after;
}

export async function setMenuStatus(recipeId: string, isOnMenu: boolean): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const recipe = await fetchRecipe(transaction, parseInput(recipeIdSchema, recipeId));
    // Not worth a history entry: nothing about the recipe itself changes.
    await writeRecipe(transaction, { ...recipe, isOnMenu: parseInput(z.boolean(), isOnMenu) });
    return { message: `${recipe.name} is ${isOnMenu ? "on" : "off"} the menu`, data: undefined };
  });
}

export async function setMenuPrice(
  recipeId: string,
  menuPrice: number | null,
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const price = parseInput(menuPriceSchema, menuPrice);
    await quickEditRecipe(transaction, recipeId, (recipe) => ({ ...recipe, menuPrice: price }));
    const message = price ? `Menu price set to ${formatMoney(price)}` : "Menu price removed";
    return { message, data: undefined };
  });
}

export async function setFoodCostTarget(
  recipeId: string,
  targetPercent: number | null,
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const target = parseInput(targetPercentSchema, targetPercent);
    await quickEditRecipe(transaction, recipeId, (recipe) => ({
      ...recipe,
      targetFoodCostPercent: target,
    }));
    const settings = await fetchSettings(transaction);
    if (target && !settings.targetFoodCostPercent) await saveTargetFoodCost(transaction, target);
    const message = target ? `Target set to ${formatPercent(target)}` : "Target removed";
    return { message, data: undefined };
  });
}

/** Changes the target that new dishes start with. */
export async function setHouseFoodCostTarget(targetPercent: number | null): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const target = parseInput(targetPercentSchema, targetPercent);
    await saveTargetFoodCost(transaction, target);
    const message = target
      ? `New dishes start at ${formatPercent(target)}`
      : "House target removed";
    return { message, data: undefined };
  });
}

export async function setIngredientYield(
  recipeId: string,
  ingredientIndex: number,
  choice: Recipe["ingredients"][number]["trimYield"],
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const index = parseInput(z.number().int().min(0), ingredientIndex);
    const trimYield = parseInput(trimYieldSchema, choice);
    const { trimYields } = await fetchKitchen(transaction);
    await quickEditRecipe(transaction, recipeId, (recipe) => ({
      ...recipe,
      ingredients: recipe.ingredients.map((ingredient, position) =>
        position === index ? { ...ingredient, trimYield } : ingredient,
      ),
    }));
    const resolved = resolveTrimYield(trimYields, trimYield);
    const message = resolved ? `${resolved.name}, ${resolved.percent}% yield` : "As purchased";
    return { message, data: undefined };
  });
}

// ---------------------------------------------------------------------------
// Trash and older versions
// ---------------------------------------------------------------------------

/** Puts back a deleted recipe or an older version, along with sub recipes it still needs. */
export async function restoreRecipe(
  historyId: string,
): Promise<ActionResult<{ recipeId: string }>> {
  return runKitchenAction(async (transaction) => {
    const history = await fetchRecipeHistory(transaction);
    const entry = history.find((candidate) => candidate.id === historyId);
    if (!entry) throw new UserFacingError("That version is gone. It may have expired.");

    const kitchen = await fetchKitchen(transaction);
    const { recipe } = entry;
    const wouldLoop = recipe.ingredients.some(
      ({ item }) =>
        item.type === "subRecipe" &&
        (item.recipeId === recipe.id || recipeContains(kitchen, item.recipeId, recipe.id)),
    );
    if (wouldLoop) {
      throw new UserFacingError("Can’t use this one. A sub recipe in it now uses this recipe.");
    }

    const deletedSubRecipes = findDeletedSubRecipes(kitchen, history, recipe);
    const recipesToRestore = [...deletedSubRecipes.map((deleted) => deleted.recipe), recipe];
    const productIds = await bringBackProducts(transaction, recipesToRestore);
    const [restored, ...restoredSubRecipes] = recipesToRestore
      .toReversed()
      .map((candidate) => replaceMissingProducts(candidate, productIds));

    await writeRecipes(transaction, restoredSubRecipes);
    const current = kitchen.recipes[recipe.id];
    if (current) await changeRecipe(transaction, current, restored);
    else await writeRecipe(transaction, restored);

    const isDeleted = entry.reason === "deleted";
    await removeHistoryEntries(transaction, [
      ...deletedSubRecipes.map((deleted) => deleted.id),
      ...(isDeleted ? [entry.id] : []),
    ]);

    const alsoRestored = joinNames(deletedSubRecipes.map((deleted) => deleted.recipe.name));
    const outcome = isDeleted
      ? `${recipe.name} is back${alsoRestored ? `, with ${alsoRestored}` : ""}`
      : "Older version is back. The one it replaced is in the Trash";
    const hasMissingProduct = restored.ingredients.some(
      ({ item }) => item.type === "unpriced" && item.name === MISSING_PRODUCT_NAME,
    );
    const warning = hasMissingProduct ? ". One product was deleted, so pick it again in Edit" : "";
    return { message: `${outcome}${warning}`, data: { recipeId: recipe.id } };
  });
}

/** Sub recipes the recipe needs that are in the trash, including ones nested inside others. */
function findDeletedSubRecipes(
  kitchen: Kitchen,
  history: RecipeHistoryEntry[],
  recipe: Recipe,
  found: Map<string, RecipeHistoryEntry> = new Map(),
): RecipeHistoryEntry[] {
  for (const { item } of recipe.ingredients) {
    if (item.type !== "subRecipe") continue;
    if (kitchen.recipes[item.recipeId] || found.has(item.recipeId)) continue;
    const deleted = history.find(
      (entry) => entry.reason === "deleted" && entry.recipeId === item.recipeId,
    );
    if (!deleted) {
      throw new UserFacingError(
        "Can’t put this back. A sub recipe it needs has been erased from the trash.",
      );
    }
    found.set(item.recipeId, deleted);
    findDeletedSubRecipes(kitchen, history, deleted.recipe, found);
  }
  return [...found.values()];
}

/**
 * Puts archived products back on the list if these recipes use them. Returns the ids of every
 * product that still exists.
 */
async function bringBackProducts(
  transaction: Transaction,
  recipesToRestore: Recipe[],
): Promise<Set<string>> {
  const activeIds = new Set((await fetchProducts(transaction)).map((product) => product.id));
  const allIds = new Set(
    (await fetchProducts(transaction, { includeArchived: true })).map((product) => product.id),
  );
  const usedIds = recipesToRestore.flatMap((recipe) =>
    recipe.ingredients.flatMap(({ item }) => (item.type === "product" ? [item.productId] : [])),
  );
  for (const id of new Set(usedIds)) {
    if (allIds.has(id) && !activeIds.has(id)) await setProductArchived(transaction, id, false);
  }
  return allIds;
}

/** A deleted product stays in the recipe as plain text, so its line and amount aren't lost. */
function replaceMissingProducts(recipe: Recipe, existingProductIds: Set<string>): Recipe {
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((ingredient): RecipeIngredient => {
      const { item } = ingredient;
      const isMissing = item.type === "product" && !existingProductIds.has(item.productId);
      return isMissing
        ? {
            ...ingredient,
            trimYield: null,
            item: { type: "unpriced", name: MISSING_PRODUCT_NAME },
          }
        : ingredient;
    }),
  };
}

export async function emptyTrash(): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    await emptyRecipeHistory(transaction);
    return { message: "Trash emptied", data: undefined };
  });
}
