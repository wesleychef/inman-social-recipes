/**
 * Product sizes: how big one piece is and what a cup weighs.
 *
 * The database stores grams, because that is what conversions need. People think in
 * "24 per case" or "6 oz each", so this file translates both ways.
 */

import { formatMoney } from "./format";
import { parsePositiveNumber, roundTo } from "./numbers";
import { findCostingOffer } from "./products";
import type { CupWeightUnit, EachSizeFormat, Product, ProductSize, WeightSource } from "./types";
import { convertQuantity, type Unit, UNITS } from "./units";

const GRAMS_PER_POUND = UNITS.lb.size;
const GRAMS_PER_OUNCE = UNITS.oz.size;
const ML_PER_CUP = UNITS.cup.size;
/** Used when a liquid's weight is unknown: water weighs 1 gram per millilitre. */
const WATER_GRAMS_PER_ML = 1;

export const EACH_SIZE_FORMAT_LABELS: Record<EachSizeFormat, string> = {
  per_pound: "per pound",
  per_case: "per case",
  oz: "ounces each",
  g: "grams each",
  lb: "pounds each",
  floz: "fluid ounces each",
  qt: "quarts each",
  gal: "gallons each",
  l: "liters each",
};

export const WEIGHT_SOURCE_LABELS: Record<WeightSource, string> = {
  pack_size: "From the pack size",
  supplier_chart: "US Foods size chart",
  standard: "Standard kitchen weight",
  estimate: "An estimate. Weigh some to confirm",
  manual: "Set by you",
};

export const UNKNOWN_SIZE: ProductSize = {
  gramsPerEach: null,
  gramsPerMl: null,
  eachWeightSource: null,
  cupWeightSource: null,
  eachSizeFormat: null,
  cupWeightUnit: "oz",
};

/** The parts of a product that sizes depend on: "per case" needs to know the case. */
export type SizedProduct = ProductSize & Pick<Product, "stockUnit" | "offers">;

/** Keeps only the size fields, for copying a size from one record to another. */
export function pickProductSize(source: ProductSize): ProductSize {
  return {
    gramsPerEach: source.gramsPerEach,
    gramsPerMl: source.gramsPerMl,
    eachWeightSource: source.eachWeightSource,
    cupWeightSource: source.cupWeightSource,
    eachSizeFormat: source.eachSizeFormat,
    cupWeightUnit: source.cupWeightUnit,
  };
}

/** Small numbers keep two decimals and larger ones keep one. */
function roundForDisplay(value: number): number {
  return roundTo(value, value < 10 ? 2 : 1);
}

function gramsPerPack(product: SizedProduct): number | null {
  const offer = findCostingOffer(product);
  if (!offer) return null;
  // Leaves out the piece weight: working it out from itself would go in a circle.
  const weights = { gramsPerEach: null, gramsPerMl: product.gramsPerMl };
  return convertQuantity(offer.packQuantity, offer.packUnit, "g", weights);
}

/** The format someone chose, or a sensible one: small items per pound, big items by ounces. */
export function eachSizeFormatFor(size: ProductSize): EachSizeFormat {
  if (size.eachSizeFormat) return size.eachSizeFormat;
  const isUnderHalfPound = !size.gramsPerEach || size.gramsPerEach < GRAMS_PER_POUND / 1.9;
  return isUnderHalfPound ? "per_pound" : "oz";
}

/** The number to show in the "how many, or how big" box. Null when unknown. */
export function eachSizeForDisplay(product: SizedProduct, format: EachSizeFormat): number | null {
  const { gramsPerEach } = product;
  if (!gramsPerEach) return null;

  if (format === "per_pound") return roundForDisplay(GRAMS_PER_POUND / gramsPerEach);
  if (format === "per_case") {
    const packGrams = gramsPerPack(product);
    return packGrams ? roundForDisplay(packGrams / gramsPerEach) : null;
  }
  const unit = UNITS[format];
  const gramsPerUnit =
    unit.family === "mass" ? unit.size : unit.size * (product.gramsPerMl ?? WATER_GRAMS_PER_ML);
  return roundForDisplay(gramsPerEach / gramsPerUnit);
}

/** Applies what someone typed in the "how many, or how big" box. Blank clears the size. */
export function setEachSize<T extends SizedProduct>(
  product: T,
  input: string,
  format: EachSizeFormat,
): T {
  const value = parsePositiveNumber(input);
  if (value === null) {
    return { ...product, gramsPerEach: null, eachWeightSource: null, eachSizeFormat: format };
  }

  const sized = { ...product, eachWeightSource: "manual" as const, eachSizeFormat: format };
  if (format === "per_pound") return { ...sized, gramsPerEach: GRAMS_PER_POUND / value };
  if (format === "per_case") {
    const packGrams = gramsPerPack(product);
    return { ...sized, gramsPerEach: packGrams ? packGrams / value : product.gramsPerEach };
  }

  const unit = UNITS[format];
  if (unit.family === "mass") return { ...sized, gramsPerEach: value * unit.size };

  // "8 fluid ounces each" needs a weight per volume. Without one, assume it's like water.
  const gramsPerMl = product.gramsPerMl ?? WATER_GRAMS_PER_ML;
  return {
    ...sized,
    gramsPerEach: value * unit.size * gramsPerMl,
    gramsPerMl,
    cupWeightSource: product.gramsPerMl ? product.cupWeightSource : "estimate",
  };
}

function gramsPerCupUnit(unit: CupWeightUnit): number {
  return unit === "g" ? 1 : GRAMS_PER_OUNCE;
}

/** The number to show in the "one cup weighs" box. Null when unknown. */
export function cupWeightForDisplay(size: ProductSize): number | null {
  if (!size.gramsPerMl) return null;
  return roundForDisplay((size.gramsPerMl * ML_PER_CUP) / gramsPerCupUnit(size.cupWeightUnit));
}

/** Applies what someone typed in the "one cup weighs" box. Blank clears it. */
export function setCupWeight<T extends ProductSize>(
  product: T,
  input: string,
  unit: CupWeightUnit,
): T {
  const value = parsePositiveNumber(input);
  if (value === null) {
    return { ...product, gramsPerMl: null, cupWeightSource: null, cupWeightUnit: unit };
  }
  return {
    ...product,
    gramsPerMl: (value * gramsPerCupUnit(unit)) / ML_PER_CUP,
    cupWeightSource: "manual",
    cupWeightUnit: unit,
  };
}

/** One line of plain facts: "3.2 per lb, $0.41 each, about 160 per case, 5.1 oz per cup". */
export function describeSize(product: SizedProduct): string {
  const { gramsPerEach, gramsPerMl, stockUnit } = product;
  const facts: string[] = [];

  if (gramsPerEach) {
    facts.push(describeEachSize(gramsPerEach));
    const pricePerEach = priceIn(product, "ea");
    if (stockUnit !== "ea" && pricePerEach) facts.push(`${pricePerEach} each`);
    const perCase = piecesPerCase(product);
    if (perCase) facts.push(`about ${perCase} per case`);
    const pricePerPound = priceIn(product, "lb");
    if (stockUnit === "ea" && pricePerPound) facts.push(`${pricePerPound} / lb`);
  }
  if (gramsPerMl) {
    facts.push(`${roundForDisplay((gramsPerMl * ML_PER_CUP) / GRAMS_PER_OUNCE)} oz per cup`);
    const pricePerCup = priceIn(product, "cup");
    if (pricePerCup) facts.push(`${pricePerCup} a cup`);
  }
  return facts.join(", ");
}

function describeEachSize(gramsPerEach: number): string {
  const fitsSeveralPerPound = gramsPerEach < GRAMS_PER_POUND / 1.5;
  if (fitsSeveralPerPound) return `${roundForDisplay(GRAMS_PER_POUND / gramsPerEach)} per lb`;
  if (gramsPerEach >= GRAMS_PER_POUND) {
    return `${roundForDisplay(gramsPerEach / GRAMS_PER_POUND)} lb each`;
  }
  return `${roundForDisplay(gramsPerEach / GRAMS_PER_OUNCE)} oz each`;
}

function priceIn(product: SizedProduct, unit: Unit): string | null {
  const offer = findCostingOffer(product);
  const stockUnits = convertQuantity(1, unit, product.stockUnit, product);
  return offer && stockUnits !== null ? formatMoney(offer.pricePerStockUnit * stockUnits) : null;
}

/** Skipped for packs sold by the piece or in ones, where the answer is already obvious. */
function piecesPerCase(product: SizedProduct): number | null {
  const offer = findCostingOffer(product);
  if (!offer || offer.packUnit === "ea" || offer.packQuantity <= 1) return null;
  const pieces = convertQuantity(offer.packQuantity, offer.packUnit, "ea", product);
  return pieces !== null && pieces >= 2 ? Math.round(pieces) : null;
}

/** - "missing": no size set  - "check": includes an estimate  - "set": good to go */
export type SizeStatus = "missing" | "check" | "set";

export function sizeStatus(size: ProductSize): SizeStatus {
  if (!size.gramsPerEach && !size.gramsPerMl) return "missing";
  const hasEstimate = [size.eachWeightSource, size.cupWeightSource].includes("estimate");
  return hasEstimate ? "check" : "set";
}
