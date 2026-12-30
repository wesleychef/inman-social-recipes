/** Inventory counts: their life cycle and what the counted stock is worth. */

import type { Unit } from "./units";

/**
 * - "open": being counted now. Only one count can be open at a time.
 * - "closed": locked, with names and prices frozen as they were that day
 * - "unlocked": a closed count that was reopened to correct a mistake
 * - "canceled": put aside, and can be brought back
 */
export const COUNT_STATUSES = ["open", "closed", "unlocked", "canceled"] as const;
export type CountStatus = (typeof COUNT_STATUSES)[number];

export interface InventoryCount {
  id: string;
  /** Calendar date, such as "2026-12-30". */
  date: string;
  status: CountStatus;
  note: string | null;
  canceledAt: string | null;
}

/** One item in a count. Everything but the quantity is frozen when the count is closed. */
export interface CountLine {
  productId: string;
  productName: string;
  category: string;
  unit: Unit;
  supplierName: string;
  /** Null means it was never counted, which is different from counting zero. */
  quantity: number | null;
  unitPrice: number | null;
}

export interface CountValue {
  total: number;
  countedItems: number;
  totalItems: number;
}

export function valueCountLines(lines: Pick<CountLine, "quantity" | "unitPrice">[]): CountValue {
  const counted = lines.filter((line) => line.quantity !== null);
  return {
    total: counted.reduce((sum, line) => sum + (line.quantity ?? 0) * (line.unitPrice ?? 0), 0),
    countedItems: counted.length,
    totalItems: lines.length,
  };
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isCalendarDate(text: string): boolean {
  return ISO_DATE_PATTERN.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`));
}
