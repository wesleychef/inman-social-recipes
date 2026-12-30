"use server";

/** Changes to the order and to price alerts. */

import { z } from "zod";

import { formatCount } from "@/domain/format";
import type { PacksByProduct } from "@/domain/ordering";
import { findPriceAlerts } from "@/domain/price-alerts";
import type { PriceAlertLimits } from "@/domain/types";
import type { ActionResult } from "@/lib/action-result";
import { fetchKitchen } from "@/server/kitchen";
import { parseInput, runKitchenAction } from "@/server/kitchen-action";
import {
  removeOrderLines,
  setOrderPacks as writeOrderPacks,
} from "@/server/repositories/order-lines";
import { updateOffers } from "@/server/repositories/products";
import { savePriceAlertLimits } from "@/server/repositories/settings";

const packsByProductSchema = z.record(z.string(), z.number().int().min(0).max(9999));

/** Sets how many packs to order. Zero takes the product off the order. */
export async function setOrderPacks(packsByProduct: PacksByProduct): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    await writeOrderPacks(transaction, parseInput(packsByProductSchema, packsByProduct));
    return { data: undefined };
  });
}

/** Clears the whole order. Returns what was on it, for undo. */
export async function resetOrder(): Promise<ActionResult<{ removed: PacksByProduct }>> {
  return runKitchenAction(async (transaction) => {
    const removed = await removeOrderLines(transaction);
    return { message: "Order reset", data: { removed } };
  });
}

/** Clears one supplier's items once they arrive. Returns what was there, for undo. */
export async function receiveOrder(
  supplierName: string,
  productIds: string[],
): Promise<ActionResult<{ removed: PacksByProduct }>> {
  return runKitchenAction(async (transaction) => {
    const removed = await removeOrderLines(
      transaction,
      parseInput(z.array(z.string()), productIds),
    );
    return { message: `${supplierName} order received and cleared`, data: { removed } };
  });
}

interface AcknowledgedPrice {
  offerId: string;
  acknowledgedPrice: number | null;
}

/** Quiets today's alerts. Returns what each offer had before, for undo. */
export async function acknowledgePriceAlerts(): Promise<
  ActionResult<{ previous: AcknowledgedPrice[] }>
> {
  return runKitchenAction(async (transaction) => {
    const alerts = findPriceAlerts(await fetchKitchen(transaction));
    await updateOffers(
      transaction,
      alerts.map(({ offer }) => ({ id: offer.id, acknowledgedPrice: offer.price })),
    );
    const previous = alerts.map(({ offer }) => ({
      offerId: offer.id,
      acknowledgedPrice: offer.acknowledgedPrice,
    }));
    return { message: `${formatCount(alerts.length, "alert")} marked seen`, data: { previous } };
  });
}

export async function restorePriceAlerts(previous: AcknowledgedPrice[]): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const schema = z.array(
      z.object({ offerId: z.string(), acknowledgedPrice: z.number().nullable() }),
    );
    const updates = parseInput(schema, previous);
    await updateOffers(
      transaction,
      updates.map(({ offerId, acknowledgedPrice }) => ({ id: offerId, acknowledgedPrice })),
    );
    return { message: "Undone", data: undefined };
  });
}

const limitSchema = z.number("Use numbers above zero.").positive("Use numbers above zero.");

export async function saveAlertLimits(limits: PriceAlertLimits): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const schema = z.object({
      changePercent: limitSchema,
      expensiveChangePercent: limitSchema,
      expensivePackPrice: limitSchema,
      expensivePricePerPound: limitSchema,
    });
    await savePriceAlertLimits(transaction, parseInput(schema, limits));
    return { message: "Limits saved", data: undefined };
  });
}
