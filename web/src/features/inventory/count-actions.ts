"use server";

/** Changes to inventory counts: starting, counting, closing, canceling and correcting. */

import { z } from "zod";

import { formatAmount, formatCalendarDate } from "@/domain/format";
import { isCalendarDate, valueCountLines } from "@/domain/inventory-counts";
import { sortByName } from "@/domain/products";
import { roundQuantity } from "@/domain/recipe-costing";
import { createReadableId } from "@/domain/text";
import type { ActionResult } from "@/lib/action-result";
import type { DatabaseSession } from "@/server/db/client";
import { UserFacingError } from "@/server/errors";
import { parseInput, runKitchenAction } from "@/server/kitchen-action";
import {
  fetchCountLines,
  fetchCounts,
  fetchOpenCount,
  insertCount,
  removeCountLine,
  requireCount,
  saveCountLines,
  toFrozenCountLine,
  updateCount,
  updateCountLine as writeCountLine,
} from "@/server/repositories/inventory-counts";
import { fetchProducts, setQuantityOnHand } from "@/server/repositories/products";

const dateSchema = z.string().refine(isCalendarDate, "Pick a date.");
const quantitySchema = z.number("Enter a number.").min(0, "Enter a number.");

export async function startCount(date: string): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const countDate = parseInput(dateSchema, date);
    if (await fetchOpenCount(transaction)) {
      throw new UserFacingError("Close the open inventory first.");
    }
    await assertDateIsFree(transaction, countDate);
    await insertCount(transaction, { id: createReadableId(countDate), date: countDate });
    return { message: `${formatCalendarDate(countDate)} inventory started`, data: undefined };
  });
}

/** Canceled counts don't block a date. */
async function assertDateIsFree(
  session: DatabaseSession,
  date: string,
  exceptCountId?: string,
): Promise<void> {
  const counts = await fetchCounts(session);
  const isTaken = counts.some(
    (count) => count.date === date && count.status !== "canceled" && count.id !== exceptCountId,
  );
  if (isTaken) throw new UserFacingError("There is already an inventory for that date.");
}

export async function changeCountDate(countId: string, date: string): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const countDate = parseInput(dateSchema, date);
    const count = await requireCount(transaction, countId);
    if (count.status === "closed") {
      throw new UserFacingError("This inventory is locked. Unlock it first.");
    }
    await assertDateIsFree(transaction, countDate, countId);
    await updateCount(transaction, countId, { date: countDate });
    return { message: `Date changed to ${formatCalendarDate(countDate)}`, data: undefined };
  });
}

/** What a product's stock was before a count, so the count can be undone. */
export interface PreviousStock {
  quantityOnHand: number;
  /** Null when it hadn't been counted yet. */
  countedQuantity: number | null;
}

/** Records an amount. It updates the stock, and the open inventory if there is one. */
export async function recordStock(
  productId: string,
  quantity: number,
): Promise<ActionResult<{ previous: PreviousStock }>> {
  return runKitchenAction(async (transaction) => {
    const counted = roundQuantity(parseInput(quantitySchema, quantity));
    const product = (await fetchProducts(transaction)).find(({ id }) => id === productId);
    if (!product) throw new UserFacingError("That item is no longer on your list.");

    const openCount = await fetchOpenCount(transaction);
    let countedQuantity: number | null = null;
    if (openCount) {
      const lines = await fetchCountLines(transaction, openCount.id);
      countedQuantity = lines.find((line) => line.productId === productId)?.quantity ?? null;
      await saveCountLines(transaction, openCount.id, [toFrozenCountLine(product, counted)]);
    }
    await setQuantityOnHand(transaction, productId, counted);

    return {
      message: `${product.name}: ${formatAmount(counted, product.stockUnit)} on hand`,
      data: { previous: { quantityOnHand: product.quantityOnHand, countedQuantity } },
    };
  });
}

export async function undoRecordStock(
  productId: string,
  previous: PreviousStock,
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const { quantityOnHand, countedQuantity } = parseInput(
      z.object({ quantityOnHand: quantitySchema, countedQuantity: quantitySchema.nullable() }),
      previous,
    );
    await setQuantityOnHand(transaction, productId, quantityOnHand);

    const openCount = await fetchOpenCount(transaction);
    if (openCount && countedQuantity === null) {
      await removeCountLine(transaction, openCount.id, productId);
    } else if (openCount) {
      await writeCountLine(transaction, openCount.id, productId, { quantity: countedQuantity });
    }
    return { message: "Undone", data: undefined };
  });
}

/** Locks the count and freezes every name and price, including items nobody counted. */
export async function closeCount(countId: string): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const count = await requireCount(transaction, countId);
    if (count.status !== "open") throw new UserFacingError("This inventory is already closed.");

    const countedLines = await fetchCountLines(transaction, countId);
    const quantities = new Map(countedLines.map((line) => [line.productId, line.quantity]));
    const products = (await fetchProducts(transaction)).filter(
      (product) => !product.isSample || quantities.has(product.id),
    );
    await saveCountLines(
      transaction,
      countId,
      sortByName(products).map((product) =>
        toFrozenCountLine(product, quantities.get(product.id) ?? null),
      ),
    );
    await updateCount(transaction, countId, {
      status: "closed",
      closedAt: new Date().toISOString(),
    });
    return { message: "Inventory closed and locked", data: undefined };
  });
}

/** Puts a count aside. What was counted stays with it, so it can be brought back. */
export async function cancelCount(countId: string): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    await requireCount(transaction, countId);
    await updateCount(transaction, countId, {
      status: "canceled",
      canceledAt: new Date().toISOString(),
    });
    return {
      message: "Inventory canceled. Retrieve it any time in Past inventories",
      data: undefined,
    };
  });
}

/** Reopens a canceled count and sets stock back to what was counted in it. */
export async function retrieveCount(countId: string): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const count = await requireCount(transaction, countId);
    if (await fetchOpenCount(transaction)) {
      throw new UserFacingError(
        "Close or cancel the open inventory first, then retrieve this one.",
      );
    }
    await assertDateIsFree(transaction, count.date, countId);

    for (const line of await fetchCountLines(transaction, countId)) {
      if (line.quantity !== null) {
        await setQuantityOnHand(transaction, line.productId, line.quantity);
      }
    }
    await updateCount(transaction, countId, { status: "open", canceledAt: null });
    return { message: `${formatCalendarDate(count.date)} inventory is back`, data: undefined };
  });
}

export async function unlockCount(countId: string): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    await assertStatus(transaction, countId, "closed");
    await updateCount(transaction, countId, { status: "unlocked" });
    return { message: "Unlocked", data: undefined };
  });
}

export async function lockCount(countId: string): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    await assertStatus(transaction, countId, "unlocked");
    await updateCount(transaction, countId, {
      status: "closed",
      closedAt: new Date().toISOString(),
    });
    const { countedItems, totalItems } = valueCountLines(
      await fetchCountLines(transaction, countId),
    );
    return { message: `Locked, ${countedItems} of ${totalItems} counted`, data: undefined };
  });
}

async function assertStatus(
  session: DatabaseSession,
  countId: string,
  expected: "closed" | "unlocked",
): Promise<void> {
  const { status } = await requireCount(session, countId);
  if (status !== expected) {
    throw new UserFacingError("Someone else changed this inventory. Reload to see it.");
  }
}

const countCorrectionSchema = z
  .object({ quantity: quantitySchema.nullable(), unitPrice: quantitySchema.nullable() })
  .partial();

/** Corrects one amount or price in an unlocked count. */
export async function correctCountLine(
  countId: string,
  productId: string,
  correction: z.infer<typeof countCorrectionSchema>,
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    await assertStatus(transaction, countId, "unlocked");
    const values = parseInput(countCorrectionSchema, correction);
    await writeCountLine(transaction, countId, productId, values);
    return { message: "Saved", data: undefined };
  });
}
