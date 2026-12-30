/** Number parsing and rounding shared by every form and calculation. */

/** Matches "3/4" and "1 1/2". */
const FRACTION_PATTERN = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/;

/**
 * Reads a number the way cooks type it: "2", "1,200", "3/4", "1 1/2", "$4.50" or "28%".
 * Returns null for blank or unreadable text so callers must handle it.
 */
export function parseNumber(input: string | number | null | undefined): number | null {
  const text = String(input ?? "")
    .replace(/[,$%]/g, "")
    .trim();
  if (text === "") return null;

  const fraction = text.match(FRACTION_PATTERN);
  if (fraction) {
    const [, whole, numerator, denominator] = fraction;
    const value = Number(whole ?? 0) + Number(numerator) / Number(denominator);
    return Number.isFinite(value) ? value : null;
  }

  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Same as `parseNumber`, but anything at or below zero counts as missing. */
export function parsePositiveNumber(input: string | number | null | undefined): number | null {
  const value = parseNumber(input);
  return value !== null && value > 0 ? value : null;
}

export function roundTo(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

export function isValidPercent(value: number | null | undefined): value is number {
  return value != null && value > 0 && value <= 100;
}
