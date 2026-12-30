/** Reads and writes inventory counts and the items counted in them. */

import { and, desc, eq } from "drizzle-orm";

import type { CountLine, InventoryCount } from "@/domain/inventory-counts";
import { findCostingOffer, MADE_IN_HOUSE_LABEL, supplierLabel } from "@/domain/products";
import { roundTo } from "@/domain/numbers";
import type { Product } from "@/domain/types";

import type { DatabaseSession } from "../db/client";
import { inventoryCountLines, inventoryCounts } from "../db/schema";
import { UserFacingError } from "../errors";

type CountRow = typeof inventoryCounts.$inferSelect;
type CountLineRow = typeof inventoryCountLines.$inferSelect;

function toInventoryCount(row: CountRow): InventoryCount {
  const { id, date, status, note, canceledAt } = row;
  return { id, date, status, note, canceledAt };
}

function toCountLine({ countId: _countId, ...line }: CountLineRow): CountLine {
  return line;
}

export async function fetchCounts(session: DatabaseSession): Promise<InventoryCount[]> {
  const rows = await session.select().from(inventoryCounts).orderBy(desc(inventoryCounts.date));
  return rows.map(toInventoryCount);
}

export async function fetchCount(
  session: DatabaseSession,
  countId: string,
): Promise<InventoryCount | null> {
  const [row] = await session.select().from(inventoryCounts).where(eq(inventoryCounts.id, countId));
  return row ? toInventoryCount(row) : null;
}

/** For changes, where a missing count means someone else removed it. */
export async function requireCount(
  session: DatabaseSession,
  countId: string,
): Promise<InventoryCount> {
  const count = await fetchCount(session, countId);
  if (!count) throw new UserFacingError("That inventory is gone. Go back and pick another.");
  return count;
}

export async function fetchOpenCount(session: DatabaseSession): Promise<InventoryCount | null> {
  const [row] = await session
    .select()
    .from(inventoryCounts)
    .where(eq(inventoryCounts.status, "open"));
  return row ? toInventoryCount(row) : null;
}

export async function fetchCountLines(
  session: DatabaseSession,
  countId: string,
): Promise<CountLine[]> {
  const rows = await session
    .select()
    .from(inventoryCountLines)
    .where(eq(inventoryCountLines.countId, countId))
    .orderBy(inventoryCountLines.productName);
  return rows.map(toCountLine);
}

/** Every line of every count, grouped by count, for the list of past inventories. */
export async function fetchLinesByCount(
  session: DatabaseSession,
): Promise<Map<string, CountLine[]>> {
  const rows = await session.select().from(inventoryCountLines);
  const rowsByCount = Map.groupBy(rows, (row) => row.countId);
  return new Map([...rowsByCount].map(([countId, lines]) => [countId, lines.map(toCountLine)]));
}

export async function insertCount(
  session: DatabaseSession,
  count: Pick<InventoryCount, "id" | "date">,
): Promise<void> {
  await session.insert(inventoryCounts).values({ ...count, status: "open" });
}

export async function updateCount(
  session: DatabaseSession,
  countId: string,
  values: Partial<Omit<CountRow, "id">>,
): Promise<void> {
  await session.update(inventoryCounts).set(values).where(eq(inventoryCounts.id, countId));
}

/** Copies a product's name and today's price into a count line. */
export function toFrozenCountLine(product: Product, quantity: number | null): CountLine {
  const offer = findCostingOffer(product);
  const supplierName = offer ? supplierLabel(offer) : "";
  return {
    productId: product.id,
    productName: product.name,
    category: product.category,
    unit: product.stockUnit,
    supplierName: product.isMadeInHouse ? MADE_IN_HOUSE_LABEL : supplierName,
    quantity,
    unitPrice: offer ? roundTo(offer.pricePerStockUnit, 6) : null,
  };
}

export async function saveCountLines(
  session: DatabaseSession,
  countId: string,
  lines: CountLine[],
): Promise<void> {
  for (const line of lines) {
    const row = { countId, ...line };
    await session
      .insert(inventoryCountLines)
      .values(row)
      .onConflictDoUpdate({
        target: [inventoryCountLines.countId, inventoryCountLines.productId],
        set: row,
      });
  }
}

export async function updateCountLine(
  session: DatabaseSession,
  countId: string,
  productId: string,
  values: Partial<Pick<CountLine, "quantity" | "unitPrice">>,
): Promise<void> {
  await session.update(inventoryCountLines).set(values).where(isCountLine(countId, productId));
}

export async function removeCountLine(
  session: DatabaseSession,
  countId: string,
  productId: string,
): Promise<void> {
  await session.delete(inventoryCountLines).where(isCountLine(countId, productId));
}

function isCountLine(countId: string, productId: string) {
  return and(
    eq(inventoryCountLines.countId, countId),
    eq(inventoryCountLines.productId, productId),
  );
}
