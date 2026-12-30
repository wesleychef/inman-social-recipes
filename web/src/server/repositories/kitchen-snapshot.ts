/**
 * Full copies of the kitchen's own data: taking one, comparing two, and going back to one.
 * Reference data isn't included, because it is loaded from files.
 */

import { and, notExists, notInArray, eq } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { isDeepStrictEqual } from "node:util";

import type { DatabaseSession } from "../db/client";
import {
  inventoryCountLines,
  inventoryCounts,
  kitchenSettings,
  orderLines,
  products,
  recipeHistory,
  recipeIngredients,
  recipes,
  supplierOffers,
  suppliers,
} from "../db/schema";

export interface KitchenSnapshot {
  suppliers: (typeof suppliers.$inferSelect)[];
  products: (typeof products.$inferSelect)[];
  supplierOffers: (typeof supplierOffers.$inferSelect)[];
  recipes: (typeof recipes.$inferSelect)[];
  recipeIngredients: (typeof recipeIngredients.$inferSelect)[];
  recipeHistory: (typeof recipeHistory.$inferSelect)[];
  inventoryCounts: (typeof inventoryCounts.$inferSelect)[];
  inventoryCountLines: (typeof inventoryCountLines.$inferSelect)[];
  orderLines: (typeof orderLines.$inferSelect)[];
  settings: (typeof kitchenSettings.$inferSelect)[];
}

export const RESTORE_SCOPES = ["everything", "recipes", "products"] as const;
export type RestoreScope = (typeof RESTORE_SCOPES)[number];

export async function takeSnapshot(session: DatabaseSession): Promise<KitchenSnapshot> {
  return {
    suppliers: await session.select().from(suppliers),
    products: await session.select().from(products),
    supplierOffers: await session.select().from(supplierOffers).orderBy(supplierOffers.id),
    recipes: await session.select().from(recipes),
    recipeIngredients: await session
      .select()
      .from(recipeIngredients)
      .orderBy(recipeIngredients.recipeId, recipeIngredients.position),
    recipeHistory: await session.select().from(recipeHistory),
    inventoryCounts: await session.select().from(inventoryCounts),
    inventoryCountLines: await session
      .select()
      .from(inventoryCountLines)
      .orderBy(inventoryCountLines.countId, inventoryCountLines.productId),
    orderLines: await session.select().from(orderLines),
    settings: await session.select().from(kitchenSettings),
  };
}

// ---------------------------------------------------------------------------
// Comparing
// ---------------------------------------------------------------------------

export interface RestoreChange {
  singular: string;
  plural: string;
  /** Changed or removed since the snapshot, so they will be put back. */
  putBack: number;
  /** Added since the snapshot, so they will be taken out. */
  takenOut: number;
}

/** What restoring would do, for showing before anything happens. */
export function compareSnapshots(
  current: KitchenSnapshot,
  target: KitchenSnapshot,
  scope: RestoreScope,
): RestoreChange[] {
  const compare = (
    singular: string,
    plural: string,
    describe: (snapshot: KitchenSnapshot) => Map<string, unknown>,
  ): RestoreChange => {
    const now = describe(current);
    const then = describe(target);
    return {
      singular,
      plural,
      putBack: [...then].filter(([id, value]) => !isDeepStrictEqual(now.get(id), value)).length,
      takenOut: [...now.keys()].filter((id) => !then.has(id)).length,
    };
  };

  const recipeChanges = compare("recipe", "recipes", recipesWithIngredients);
  const productChanges = compare("product", "products", productsWithOffers);
  const settingChanges = compare("setting", "settings", (snapshot) => settingsById(snapshot));
  const changesByScope: Record<RestoreScope, () => RestoreChange[]> = {
    recipes: () => [recipeChanges],
    products: () => [productChanges, settingChanges],
    everything: () => [
      recipeChanges,
      productChanges,
      settingChanges,
      compare("order line", "order lines", orderLinesByProduct),
      compare("inventory", "inventories", countsWithLines),
    ],
  };
  return changesByScope[scope]().filter((change) => change.putBack + change.takenOut > 0);
}

/** Pairs each parent row with its child rows, so a changed ingredient counts as a changed recipe. */
function withChildren<Parent extends { id: string }, Child>(
  parents: Parent[],
  children: Child[],
  parentIdOf: (child: Child) => string,
): Map<string, unknown> {
  const childrenByParent = Map.groupBy(children, parentIdOf);
  return new Map(
    parents.map((parent) => [parent.id, [parent, childrenByParent.get(parent.id) ?? []]]),
  );
}

function recipesWithIngredients(snapshot: KitchenSnapshot) {
  return withChildren(snapshot.recipes, snapshot.recipeIngredients, (line) => line.recipeId);
}

function productsWithOffers(snapshot: KitchenSnapshot) {
  return withChildren(snapshot.products, snapshot.supplierOffers, (offer) => offer.productId);
}

function countsWithLines(snapshot: KitchenSnapshot) {
  return withChildren(
    snapshot.inventoryCounts,
    snapshot.inventoryCountLines,
    (line) => line.countId,
  );
}

function orderLinesByProduct(snapshot: KitchenSnapshot): Map<string, unknown> {
  return new Map(snapshot.orderLines.map((line) => [line.productId, line]));
}

function settingsById(snapshot: KitchenSnapshot): Map<string, unknown> {
  return new Map(snapshot.settings.map((settings) => [String(settings.id), settings]));
}

// ---------------------------------------------------------------------------
// Going back
// ---------------------------------------------------------------------------

/**
 * Puts the kitchen back the way it was. Must run in a transaction, because it empties tables
 * before filling them again.
 *
 * The order matters: recipes point at products, so recipes are removed first and added last.
 */
export async function applySnapshot(
  session: DatabaseSession,
  snapshot: KitchenSnapshot,
  scope: RestoreScope,
): Promise<void> {
  const includesRecipes = scope !== "products";
  const includesProducts = scope !== "recipes";

  if (includesRecipes) {
    await session.delete(recipeIngredients);
    await session.delete(recipes);
  }

  await restoreSuppliers(session, snapshot);
  if (includesProducts) {
    await restoreProducts(session, snapshot, snapshot.products);
  } else {
    await restoreProducts(session, snapshot, await findMissingProducts(session, snapshot));
  }

  if (includesRecipes) {
    await insertRows(session, recipes, snapshot.recipes);
    await insertRows(session, recipeIngredients, snapshot.recipeIngredients);
  }
  if (includesProducts) {
    await removeProductsAddedSince(session, snapshot);
    await session.delete(kitchenSettings);
    await insertRows(session, kitchenSettings, snapshot.settings);
  }
  if (scope === "everything") {
    await session.delete(orderLines);
    await insertRows(session, orderLines, snapshot.orderLines);
    await session.delete(inventoryCounts);
    await insertRows(session, inventoryCounts, snapshot.inventoryCounts);
    await insertRows(session, inventoryCountLines, snapshot.inventoryCountLines);
    // History is only ever added to, so restoring never loses a newer version.
    await insertRows(session, recipeHistory, snapshot.recipeHistory);
  }
}

async function restoreSuppliers(
  session: DatabaseSession,
  snapshot: KitchenSnapshot,
): Promise<void> {
  await insertRows(session, suppliers, snapshot.suppliers);
}

async function restoreProducts(
  session: DatabaseSession,
  snapshot: KitchenSnapshot,
  productsToRestore: KitchenSnapshot["products"],
): Promise<void> {
  const offersByProduct = Map.groupBy(snapshot.supplierOffers, (offer) => offer.productId);
  for (const product of productsToRestore) {
    await session
      .insert(products)
      .values(product)
      .onConflictDoUpdate({ target: products.id, set: product });
    await session.delete(supplierOffers).where(eq(supplierOffers.productId, product.id));
    await insertRows(session, supplierOffers, offersByProduct.get(product.id) ?? []);
  }
}

/** Products that restored recipes need but that have been deleted or archived since. */
async function findMissingProducts(
  session: DatabaseSession,
  snapshot: KitchenSnapshot,
): Promise<KitchenSnapshot["products"]> {
  const activeProducts = await session
    .select({ id: products.id })
    .from(products)
    .where(eq(products.isArchived, false));
  const activeIds = new Set(activeProducts.map((product) => product.id));
  const neededIds = new Set(snapshot.recipeIngredients.map((line) => line.productId));
  return snapshot.products.filter(
    (product) => neededIds.has(product.id) && !activeIds.has(product.id),
  );
}

/** Leaves a newer product alone if a recipe uses it, so no recipe loses an ingredient. */
async function removeProductsAddedSince(
  session: DatabaseSession,
  snapshot: KitchenSnapshot,
): Promise<void> {
  const snapshotIds = snapshot.products.map((product) => product.id);
  const recipesUsingProduct = session
    .select()
    .from(recipeIngredients)
    .where(eq(recipeIngredients.productId, products.id));
  await session
    .delete(products)
    .where(
      and(
        snapshotIds.length > 0 ? notInArray(products.id, snapshotIds) : undefined,
        notExists(recipesUsingProduct),
      ),
    );
}

/** Postgres limits how many values fit in one statement, so long lists are split up. */
const ROWS_PER_INSERT = 500;

/** Rows that already exist are left as they are. */
async function insertRows<Table extends PgTable>(
  session: DatabaseSession,
  table: Table,
  rows: Table["$inferInsert"][],
): Promise<void> {
  for (let start = 0; start < rows.length; start += ROWS_PER_INSERT) {
    await session
      .insert(table)
      .values(rows.slice(start, start + ROWS_PER_INSERT))
      .onConflictDoNothing();
  }
}
