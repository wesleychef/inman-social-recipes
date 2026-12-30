/** Reads and writes how many packs of each product are on the next order. */

import { eq, inArray } from "drizzle-orm";

import type { PacksByProduct } from "@/domain/ordering";

import type { DatabaseSession } from "../db/client";
import { orderLines } from "../db/schema";

export async function fetchOrderPacks(session: DatabaseSession): Promise<PacksByProduct> {
  const rows = await session.select().from(orderLines);
  return Object.fromEntries(rows.map(({ productId, packs }) => [productId, packs]));
}

/** Zero packs takes the product off the order. */
export async function setOrderPacks(
  session: DatabaseSession,
  packsByProduct: PacksByProduct,
): Promise<void> {
  for (const [productId, packs] of Object.entries(packsByProduct)) {
    if (packs <= 0) {
      await session.delete(orderLines).where(eq(orderLines.productId, productId));
      continue;
    }
    await session
      .insert(orderLines)
      .values({ productId, packs })
      .onConflictDoUpdate({ target: orderLines.productId, set: { packs } });
  }
}

/** Takes products off the order and returns what was there, so it can be undone. */
export async function removeOrderLines(
  session: DatabaseSession,
  productIds?: string[],
): Promise<PacksByProduct> {
  const removed = await session
    .delete(orderLines)
    .where(productIds ? inArray(orderLines.productId, productIds) : undefined)
    .returning();
  return Object.fromEntries(removed.map(({ productId, packs }) => [productId, packs]));
}
