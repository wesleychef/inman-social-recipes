/** Turns spoken amounts such as "two cases and a half pound" into numbers. */

import { parseNumber } from "../numbers";
import { findCostingOffer } from "../products";
import { normalizeText } from "../text";
import type { Product } from "../types";
import { convertQuantity, type Unit } from "../units";

/** Unit words in singular form, because `normalizeText` has already removed plurals. */
export const SPOKEN_UNITS: Record<string, Unit> = {
  can: "ea",
  bunch: "ea",
  bunche: "ea",
  piece: "ea",
  head: "ea",
  each: "ea",
  gram: "g",
  g: "g",
  kilo: "kg",
  kilogram: "kg",
  kg: "kg",
  ounce: "oz",
  oz: "oz",
  pound: "lb",
  lb: "lb",
  milliliter: "ml",
  ml: "ml",
  liter: "l",
  litre: "l",
  l: "l",
  teaspoon: "tsp",
  tsp: "tsp",
  tablespoon: "tbsp",
  tbsp: "tbsp",
  "fluid ounce": "floz",
  cup: "cup",
  pint: "pt",
  pt: "pt",
  quart: "qt",
  qt: "qt",
  gallon: "gal",
  gal: "gal",
};

/** Words for the supplier's pack, whatever size that is for the product. */
const PACK_WORD_PATTERN = "case|pack|box|boxe|bag|carton";

export const NUMBER_PATTERN = String.raw`\d+/\d+|\d*\.?\d+`;

/** Longest first, so "fluid ounce" is tried before "ounce". */
export function unitWordPattern(): string {
  return Object.keys(SPOKEN_UNITS)
    .sort((a, b) => b.length - a.length)
    .join("|");
}

/** A number with an optional unit or pack word: "12", "3 pound", "2 case". */
const AMOUNT_PATTERN = new RegExp(
  `(${NUMBER_PATTERN}) ?(?:(${PACK_WORD_PATTERN}|${unitWordPattern()})\\b)?`,
  "g",
);

const FILLER_IN_COUNT = "we have|i have|about|there are|there is|and";
/** Matches speech that is only an amount, so it must be for the item being counted. */
export const AMOUNT_ONLY_PATTERN = new RegExp(
  `^(?:(?:${FILLER_IN_COUNT}|${NUMBER_PATTERN}|${unitWordPattern()}|${PACK_WORD_PATTERN})\\s*)+$`,
);

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
};

/** Normalizes speech and writes its numbers as digits: "two and a half" becomes "2.5". */
export function normalizeSpeech(transcript: string): string {
  return (
    normalizeText(transcript)
      .replace(/\b(a )?half\b/g, "0.5")
      .replace(/\b(\w+)\b/g, (word) => String(NUMBER_WORDS[word] ?? word))
      // "20 5" was said as "twenty five".
      .replace(/\b(\d0) (\d)\b/g, (_, tens, ones) => String(Number(tens) + Number(ones)))
      .replace(/\b(\d+) and (?:a )?0\.5\b/g, "$1.5")
      .replace(/\ba(?=(?: \w+)? (?:case|box|bag|pound|gallon|quart|dozen)\b)/g, "1")
      .replace(/([\d.]+) dozen\b/g, (_, dozens) => `${Number(dozens) * 12} each`)
      // Microphones sometimes hear a teen number twice.
      .replace(/\b(1[0-9]) (?=\1\b)/g, "")
  );
}

/** Removes every amount, leaving the words that name the item. */
export function removeAmounts(text: string): string {
  return text.replace(AMOUNT_PATTERN, " ");
}

/**
 * Adds up every amount in the text, in the product's stock unit: "2 case and 3 pound".
 * Returns null when there is no number, or one of the units doesn't convert.
 */
export function parseStockAmount(
  text: string,
  product: Pick<Product, "stockUnit" | "offers" | "gramsPerEach" | "gramsPerMl">,
): number | null {
  const packWord = new RegExp(`^(${PACK_WORD_PATTERN})$`);
  let total: number | null = null;

  for (const [, numberText, unitWord] of text.matchAll(AMOUNT_PATTERN)) {
    const quantity = parseNumber(numberText);
    if (quantity === null) return null;

    let stockUnits: number | null = quantity;
    if (unitWord && packWord.test(unitWord)) {
      const offer = findCostingOffer(product);
      stockUnits = offer ? quantity * offer.stockUnitsPerPack : null;
    } else if (unitWord) {
      stockUnits = convertQuantity(quantity, SPOKEN_UNITS[unitWord], product.stockUnit, product);
    }
    if (stockUnits === null) return null;
    total = (total ?? 0) + stockUnits;
  }
  return total;
}
