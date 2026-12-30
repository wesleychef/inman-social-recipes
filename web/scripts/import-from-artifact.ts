/**
 * Moves a kitchen over from the original app:
 *
 *   npm run db:import -- kitchen-export.json
 *
 * The file holds one object per collection (products, recipes, order, counts, trash and
 * settings), with documents keyed by id. Run `npm run db:setup` first. Everything is
 * written in one transaction, so a problem halfway leaves the database as it was.
 */

import "./load-env";

import { readFile } from "node:fs/promises";

import { formatCount } from "@/domain/format";
import { db, pool, type Transaction } from "@/server/db/client";
import { inventoryCounts, trimYields } from "@/server/db/schema";
import { saveCountLines } from "@/server/repositories/inventory-counts";
import { setOrderPacks } from "@/server/repositories/order-lines";
import { writeProduct, writeSupplier } from "@/server/repositories/products";
import { writeHistoryEntries, writeRecipes } from "@/server/repositories/recipes";
import { savePriceAlertLimits, saveTargetFoodCost } from "@/server/repositories/settings";

import {
  type ArtifactExport,
  convertArtifactExport,
  type ConvertedKitchen,
} from "./artifact-format";
import { readProductSizes, withKnownSize } from "./reference-files";

async function importKitchen(filePath: string): Promise<void> {
  const source = JSON.parse(await readFile(filePath, "utf8")) as ArtifactExport;
  const yieldRows = await db.select({ id: trimYields.id }).from(trimYields);
  if (yieldRows.length === 0) {
    throw new Error("The reference data isn't loaded yet. Run `npm run db:setup` first.");
  }

  const kitchen = convertArtifactExport(source, new Set(yieldRows.map((row) => row.id)));
  await db.transaction((transaction) => writeKitchen(transaction, kitchen));

  console.log(
    `Imported ${formatCount(kitchen.products.length, "product")}, ` +
      `${formatCount(kitchen.recipes.length, "recipe")}, ` +
      `${formatCount(kitchen.counts.length, "inventory", "inventories")} and ` +
      `${formatCount(kitchen.history.length, "older version")}.`,
  );
  for (const warning of kitchen.warnings) console.warn(`Check this: ${warning}`);
}

async function writeKitchen(transaction: Transaction, kitchen: ConvertedKitchen): Promise<void> {
  const knownSizes = await readProductSizes();

  for (const supplier of kitchen.suppliers) await writeSupplier(transaction, supplier);
  for (const { product, isArchived } of kitchen.products) {
    await writeProduct(transaction, withKnownSize(product, knownSizes), { isArchived });
  }
  await writeRecipes(transaction, kitchen.recipes);
  await writeHistoryEntries(transaction, kitchen.history);

  for (const { lines, openedAt, ...count } of kitchen.counts) {
    const row = { ...count, openedAt: openedAt ?? new Date().toISOString() };
    await transaction
      .insert(inventoryCounts)
      .values(row)
      .onConflictDoUpdate({ target: inventoryCounts.id, set: row });
    await saveCountLines(transaction, count.id, lines);
  }

  await setOrderPacks(transaction, kitchen.packsByProduct);
  await saveTargetFoodCost(transaction, kitchen.settings.targetFoodCostPercent);
  await savePriceAlertLimits(transaction, kitchen.settings.priceAlertLimits);
}

const [filePath] = process.argv.slice(2);
try {
  if (!filePath) throw new Error("Say which file to import: npm run db:import -- export.json");
  await importKitchen(filePath);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
