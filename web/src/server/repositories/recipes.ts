/** Reads and writes recipes, and keeps a copy of each one before it changes. */

import { and, desc, eq, gt, inArray, lt } from "drizzle-orm";
import { isDeepStrictEqual } from "node:util";

import { createReadableId } from "@/domain/text";
import type { IngredientItem, Recipe, RecipeIngredient, TrimYieldChoice } from "@/domain/types";

import type { DatabaseSession } from "../db/client";
import { recipeHistory, recipeIngredients, recipes } from "../db/schema";
import { UserFacingError } from "../errors";

type RecipeRow = typeof recipes.$inferSelect;
type IngredientRow = typeof recipeIngredients.$inferSelect;
export type RecipeHistoryEntry = typeof recipeHistory.$inferSelect;

const ONE_DAY_IN_MS = 24 * 60 * 60 * 1000;
export const HISTORY_DAYS_KEPT = 90;
/** One-tap changes this close together count as a single change. */
const QUICK_EDIT_WINDOW_IN_MS = 10 * 60 * 1000;

// ---------------------------------------------------------------------------
// Rows to recipes and back
// ---------------------------------------------------------------------------

function toRecipe(row: RecipeRow, ingredientRows: IngredientRow[]): Recipe {
  return { ...row, ingredients: ingredientRows.map(toIngredient) };
}

function toIngredient(row: IngredientRow): RecipeIngredient {
  return {
    item: toIngredientItem(row),
    quantity: row.quantity,
    unit: row.unit,
    trimYield: toTrimYieldChoice(row),
  };
}

function toIngredientItem(row: IngredientRow): IngredientItem {
  if (row.productId) return { type: "product", productId: row.productId };
  if (row.subRecipeId) return { type: "subRecipe", recipeId: row.subRecipeId };
  const name = row.customName ?? "";
  return row.recipeOnlyPricing
    ? { type: "recipeOnly", name, pricing: row.recipeOnlyPricing }
    : { type: "unpriced", name };
}

function toTrimYieldChoice(row: IngredientRow): TrimYieldChoice | null {
  if (row.trimYieldId) return { type: "standard", trimYieldId: row.trimYieldId };
  if (row.customYieldPercent) return { type: "custom", percent: row.customYieldPercent };
  return null;
}

function toIngredientRow(
  recipeId: string,
  position: number,
  { item, quantity, unit, trimYield }: RecipeIngredient,
): typeof recipeIngredients.$inferInsert {
  const isCustom = item.type === "recipeOnly" || item.type === "unpriced";
  return {
    recipeId,
    position,
    productId: item.type === "product" ? item.productId : null,
    subRecipeId: item.type === "subRecipe" ? item.recipeId : null,
    customName: isCustom ? item.name : null,
    recipeOnlyPricing: item.type === "recipeOnly" ? item.pricing : null,
    quantity,
    unit,
    trimYieldId: trimYield?.type === "standard" ? trimYield.trimYieldId : null,
    customYieldPercent: trimYield?.type === "custom" ? trimYield.percent : null,
  };
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export async function fetchRecipes(session: DatabaseSession): Promise<Recipe[]> {
  const recipeRows = await session.select().from(recipes);
  const ingredientRows = await session
    .select()
    .from(recipeIngredients)
    .orderBy(recipeIngredients.position);
  const ingredientsByRecipe = Map.groupBy(ingredientRows, (row) => row.recipeId);
  return recipeRows.map((row) => toRecipe(row, ingredientsByRecipe.get(row.id) ?? []));
}

export async function fetchRecipe(session: DatabaseSession, recipeId: string): Promise<Recipe> {
  const [row] = await session.select().from(recipes).where(eq(recipes.id, recipeId));
  if (!row) throw new UserFacingError("That recipe is gone. It may have been deleted.");
  const ingredientRows = await session
    .select()
    .from(recipeIngredients)
    .where(eq(recipeIngredients.recipeId, recipeId))
    .orderBy(recipeIngredients.position);
  return toRecipe(row, ingredientRows);
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** Adds or replaces a recipe and all of its ingredients. Doesn't touch history. */
export async function writeRecipe(session: DatabaseSession, recipe: Recipe): Promise<void> {
  const { ingredients, ...row } = recipe;
  await session.insert(recipes).values(row).onConflictDoUpdate({ target: recipes.id, set: row });
  await session.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipe.id));
  if (ingredients.length > 0) {
    await session
      .insert(recipeIngredients)
      .values(ingredients.map((line, position) => toIngredientRow(recipe.id, position, line)));
  }
}

/**
 * Writes several recipes that may contain each other. They are all added without ingredients
 * first, because an ingredient line can only point at a recipe that already exists.
 */
export async function writeRecipes(session: DatabaseSession, batch: Recipe[]): Promise<void> {
  for (const recipe of batch) await writeRecipe(session, { ...recipe, ingredients: [] });
  for (const recipe of batch) await writeRecipe(session, recipe);
}

/** Saves a change to an existing recipe, keeping the old version if anything is different. */
export async function changeRecipe(
  session: DatabaseSession,
  before: Recipe,
  after: Recipe,
  { isQuickEdit = false } = {},
): Promise<void> {
  if (isDeepStrictEqual(before, after)) return;
  const isCovered = isQuickEdit && (await hasRecentQuickEdit(session, before.id));
  if (!isCovered) await keepRecipeCopy(session, before, "changed", isQuickEdit);
  await writeRecipe(session, after);
}

/** Moves a recipe to the trash. Returns the history id, which can bring it back. */
export async function deleteRecipe(session: DatabaseSession, recipeId: string): Promise<string> {
  const recipe = await fetchRecipe(session, recipeId);
  const historyId = await keepRecipeCopy(session, recipe, "deleted");
  await session.delete(recipes).where(eq(recipes.id, recipeId));
  return historyId;
}

/**
 * Deletes recipes for good, without keeping a copy. Ingredient lines go first, because some
 * of these recipes may be sub recipes of the others.
 */
export async function deleteRecipes(session: DatabaseSession, recipeIds: string[]): Promise<void> {
  if (recipeIds.length === 0) return;
  await session.delete(recipeIngredients).where(inArray(recipeIngredients.recipeId, recipeIds));
  await session.delete(recipes).where(inArray(recipes.id, recipeIds));
}

// ---------------------------------------------------------------------------
// History: older versions and the trash
// ---------------------------------------------------------------------------

/** Adds history entries as they are, for imports. */
export async function writeHistoryEntries(
  session: DatabaseSession,
  entries: RecipeHistoryEntry[],
): Promise<void> {
  for (const entry of entries) {
    await session.insert(recipeHistory).values(entry).onConflictDoNothing();
  }
}

async function keepRecipeCopy(
  session: DatabaseSession,
  recipe: Recipe,
  reason: RecipeHistoryEntry["reason"],
  isQuickEdit = false,
): Promise<string> {
  const id = createReadableId(recipe.name);
  await session
    .insert(recipeHistory)
    .values({ id, recipeId: recipe.id, reason, recipe, isQuickEdit });
  return id;
}

async function hasRecentQuickEdit(session: DatabaseSession, recipeId: string): Promise<boolean> {
  const [latest] = await session
    .select()
    .from(recipeHistory)
    .where(and(eq(recipeHistory.recipeId, recipeId), eq(recipeHistory.reason, "changed")))
    .orderBy(desc(recipeHistory.createdAt))
    .limit(1);
  const windowStart = Date.now() - QUICK_EDIT_WINDOW_IN_MS;
  return Boolean(latest?.isQuickEdit) && Date.parse(latest.createdAt) > windowStart;
}

/** When a history entry has to be newer than to still count. */
function historyCutoff(): string {
  return new Date(Date.now() - HISTORY_DAYS_KEPT * ONE_DAY_IN_MS).toISOString();
}

/** How long until a history entry is erased for good. */
export function historyDaysLeft(entry: Pick<RecipeHistoryEntry, "createdAt">): number {
  const erasedAt = Date.parse(entry.createdAt) + HISTORY_DAYS_KEPT * ONE_DAY_IN_MS;
  return Math.max(0, Math.ceil((erasedAt - Date.now()) / ONE_DAY_IN_MS));
}

/** History that hasn't expired, newest first, for one recipe or for all of them. */
export async function fetchRecipeHistory(
  session: DatabaseSession,
  recipeId?: string,
): Promise<RecipeHistoryEntry[]> {
  return session
    .select()
    .from(recipeHistory)
    .where(
      and(
        gt(recipeHistory.createdAt, historyCutoff()),
        recipeId ? eq(recipeHistory.recipeId, recipeId) : undefined,
      ),
    )
    .orderBy(desc(recipeHistory.createdAt));
}

export async function removeHistoryEntries(
  session: DatabaseSession,
  historyIds: string[],
): Promise<void> {
  if (historyIds.length > 0) {
    await session.delete(recipeHistory).where(inArray(recipeHistory.id, historyIds));
  }
}

export async function emptyRecipeHistory(session: DatabaseSession): Promise<void> {
  await session.delete(recipeHistory);
}

export async function removeExpiredHistory(session: DatabaseSession): Promise<void> {
  await session.delete(recipeHistory).where(lt(recipeHistory.createdAt, historyCutoff()));
}
