/**
 * Kitchen units and how to convert between them.
 *
 * Every unit belongs to a family (mass, volume or count). Units in the same family
 * convert directly. Crossing families, such as cups to pounds, needs to know what the
 * product weighs, which is what `UnitWeights` carries.
 */

export type UnitFamily = "mass" | "volume" | "count";

interface UnitDefinition {
  family: UnitFamily;
  /** Size in the family's base unit: grams for mass, millilitres for volume, one for count. */
  size: number;
  label: string;
}

/** Listed in the order they appear in unit menus. */
export const UNITS = {
  g: { family: "mass", size: 1, label: "g" },
  kg: { family: "mass", size: 1000, label: "kg" },
  oz: { family: "mass", size: 28.3495, label: "oz" },
  lb: { family: "mass", size: 453.592, label: "lb" },
  ml: { family: "volume", size: 1, label: "ml" },
  l: { family: "volume", size: 1000, label: "L" },
  tsp: { family: "volume", size: 4.92892, label: "tsp" },
  tbsp: { family: "volume", size: 14.7868, label: "tbsp" },
  floz: { family: "volume", size: 29.5735, label: "fl oz" },
  cup: { family: "volume", size: 236.588, label: "cup" },
  pt: { family: "volume", size: 473.176, label: "pt" },
  qt: { family: "volume", size: 946.353, label: "qt" },
  gal: { family: "volume", size: 3785.41, label: "gal" },
  ea: { family: "count", size: 1, label: "ea" },
} as const satisfies Record<string, UnitDefinition>;

export type Unit = keyof typeof UNITS;

export const ALL_UNITS = Object.keys(UNITS) as [Unit, ...Unit[]];

/** What a product weighs, used to convert between families. Null means nobody has set it. */
export interface UnitWeights {
  gramsPerEach?: number | null;
  gramsPerMl?: number | null;
}

export interface Amount {
  quantity: number;
  unit: Unit;
}

/**
 * Units a cook would step through when an amount grows or shrinks.
 * The first ladder that contains a unit is the one used for it.
 */
const READABLE_UNIT_LADDERS: Unit[][] = [
  ["g", "kg"],
  ["oz", "lb"],
  ["ml", "l"],
  ["tsp", "tbsp", "cup", "qt", "gal"],
  ["floz", "cup", "qt", "gal"],
  ["pt", "qt", "gal"],
  ["ea"],
];

/** Slightly under 1, so 0.9999 lb still reads as a pound after floating point maths. */
const NEARLY_ONE = 0.999;
const QUARTER_TOLERANCE = 0.02;

export function unitFamily(unit: Unit): UnitFamily {
  return UNITS[unit].family;
}

export function unitLabel(unit: Unit): string {
  return UNITS[unit].label;
}

export function unitsInFamily(family: UnitFamily): Unit[] {
  return ALL_UNITS.filter((unit) => UNITS[unit].family === family);
}

/** Converts an amount, or returns null when the product's weights are needed but unknown. */
export function convertQuantity(
  quantity: number,
  from: Unit,
  to: Unit,
  weights: UnitWeights = {},
): number | null {
  const source = UNITS[from];
  const target = UNITS[to];
  const inSourceBase = quantity * source.size;

  const inTargetBase =
    source.family === target.family
      ? inSourceBase
      : fromGrams(toGrams(inSourceBase, source.family, weights), target.family, weights);

  if (inTargetBase === null) return null;
  const converted = inTargetBase / target.size;
  return Number.isFinite(converted) ? converted : null;
}

function toGrams(baseAmount: number, family: UnitFamily, weights: UnitWeights): number | null {
  const gramsPerBaseUnit = gramsPerBase(family, weights);
  return gramsPerBaseUnit ? baseAmount * gramsPerBaseUnit : null;
}

function fromGrams(grams: number | null, family: UnitFamily, weights: UnitWeights): number | null {
  const gramsPerBaseUnit = gramsPerBase(family, weights);
  return grams !== null && gramsPerBaseUnit ? grams / gramsPerBaseUnit : null;
}

function gramsPerBase(family: UnitFamily, weights: UnitWeights): number | null {
  if (family === "mass") return 1;
  return (family === "volume" ? weights.gramsPerMl : weights.gramsPerEach) ?? null;
}

/**
 * Picks the unit a cook would use for a scaled amount: 48 tsp becomes 1 cup.
 * Spoons and cups only move up when the result lands on a clean quarter, because
 * "1.37 cups" is harder to measure than the tablespoons it came from.
 */
export function toReadableAmount(quantity: number, unit: Unit): Amount {
  const ladder = READABLE_UNIT_LADDERS.find((units) => units.includes(unit)) ?? [unit];
  const largestFirst = ladder
    .map((candidate) => ({
      quantity: convertQuantity(quantity, unit, candidate) ?? 0,
      unit: candidate,
    }))
    .filter((amount) => amount.quantity >= NEARLY_ONE)
    .reverse();

  const measuresByScaleOrLitre = unitFamily(unit) === "mass" || unit === "ml" || unit === "l";
  if (measuresByScaleOrLitre) {
    const smallestUnit = ladder[0];
    return (
      largestFirst[0] ?? {
        quantity: convertQuantity(quantity, unit, smallestUnit) ?? quantity,
        unit: smallestUnit,
      }
    );
  }

  const cleanQuarter = largestFirst.find(({ quantity: candidate }) => {
    const quarters = candidate * 4;
    return Math.abs(quarters - Math.round(quarters)) < QUARTER_TOLERANCE;
  });
  if (cleanQuarter) return cleanQuarter;
  if (quantity < 1 && largestFirst[0]) return largestFirst[0];
  return { quantity, unit };
}
