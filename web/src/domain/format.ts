/** Turns numbers, money and dates into the text people read. */

import { KITCHEN_TIME_ZONE } from "@/config";
import { type Unit, unitLabel } from "./units";

/** Up to 2 decimals, or 3 below one so small amounts keep their meaning. */
export function formatNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "";
  return String(Number(value.toFixed(value < 1 ? 3 : 2)));
}

export function formatAmount(quantity: number, unit: Unit): string {
  return `${formatNumber(quantity)} ${unitLabel(unit)}`;
}

/** Shows up to 4 decimals under a cent, where unit prices of cheap items live. */
export function formatMoney(value: number | null | undefined): string {
  if (value == null) return "No price";
  const isUnderACent = value > 0 && value < 0.01;
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: isUnderACent ? 4 : 2,
  });
}

/** Adds " +" when some ingredients have no price, so a total never looks complete when it isn't. */
export function formatPartialMoney(value: number, missingPriceCount: number): string {
  return `${formatMoney(value)}${missingPriceCount > 0 ? " +" : ""}`;
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1).replace(/\.0$/, "")}%`;
}

/** formatCount(2, "item") is "2 items". Pass the plural when adding "s" isn't enough. */
export function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

type DateInput = Date | string | number;

/** "Dec 30" */
export function formatShortDate(date: DateInput): string {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: KITCHEN_TIME_ZONE,
  });
}

/** "December 30, 2026 at 4:05 PM" */
export function formatDateTime(date: DateInput): string {
  const moment = new Date(date);
  const day = moment.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: KITCHEN_TIME_ZONE,
  });
  return `${day} at ${formatTime(moment)}`;
}

export function formatTime(date: DateInput): string {
  return new Date(date).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: KITCHEN_TIME_ZONE,
  });
}

/** "December 30, 2026" from a calendar date such as "2026-12-30". Time zones never shift it. */
export function formatCalendarDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Today's date in the kitchen, as "2026-12-30". */
export function todayInKitchen(now: Date = new Date()): string {
  // The Swedish locale formats dates as YYYY-MM-DD.
  return now.toLocaleDateString("sv-SE", { timeZone: KITCHEN_TIME_ZONE });
}
