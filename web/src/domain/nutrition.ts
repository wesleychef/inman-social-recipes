/** Nutrition and allergens for a recipe, added up from its ingredients. */

import { ingredientName, isPlate, MAX_RECIPE_DEPTH } from "./recipes";
import { normalizeText } from "./text";
import {
  type Allergen,
  ALLERGENS,
  type Kitchen,
  type NutrientAmounts,
  type NutritionFacts,
  type Recipe,
} from "./types";
import { convertQuantity, type Unit, unitFamily, unitLabel } from "./units";

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  milk: "Milk",
  eggs: "Eggs",
  fish: "Fish",
  shellfish: "Shellfish",
  tree_nuts: "Tree nuts",
  peanuts: "Peanuts",
  wheat: "Wheat",
  soy: "Soy",
  sesame: "Sesame",
};

export interface NutrientRow {
  key: keyof NutrientAmounts;
  label: string;
  unit: "" | "g" | "mg";
  /** Shown indented under the row above it, like on a food label. */
  isPartOfRowAbove: boolean;
}

/** In the order a food label lists them. */
export const NUTRIENT_ROWS: NutrientRow[] = [
  { key: "calories", label: "Calories", unit: "", isPartOfRowAbove: false },
  { key: "fat", label: "Fat", unit: "g", isPartOfRowAbove: false },
  { key: "saturatedFat", label: "Saturated fat", unit: "g", isPartOfRowAbove: true },
  { key: "carbs", label: "Carbs", unit: "g", isPartOfRowAbove: false },
  { key: "sugar", label: "Sugar", unit: "g", isPartOfRowAbove: true },
  { key: "fiber", label: "Fiber", unit: "g", isPartOfRowAbove: true },
  { key: "protein", label: "Protein", unit: "g", isPartOfRowAbove: false },
  { key: "sodium", label: "Sodium", unit: "mg", isPartOfRowAbove: false },
];

const NO_NUTRIENTS: NutrientAmounts = {
  calories: 0,
  protein: 0,
  fat: 0,
  saturatedFat: 0,
  carbs: 0,
  sugar: 0,
  fiber: 0,
  sodium: 0,
};

/** Ingredient names listed under each allergen they bring in. */
type IngredientsByAllergen = Partial<Record<Allergen, string[]>>;

export interface RecipeNutrition {
  totals: NutrientAmounts;
  contains: IngredientsByAllergen;
  /** The allergen might be in these: someone has to read the label. */
  checkLabelFor: IngredientsByAllergen;
  /** Blends and sauces whose whole label should be read. */
  readLabel: string[];
  /** Ingredients missing from the totals, so the real numbers are higher. */
  notCounted: string[];
  /** Ingredients whose allergens nobody has entered. */
  allergensUnknown: string[];
}

/** Plain water has no nutrition or allergens, so it is never reported as unknown. */
const WATER_PATTERN = /^((cold|warm|hot|tap|filtered|boiling|iced?) )*water$|^ice$/;

export function isWater(ingredientText: string): boolean {
  return WATER_PATTERN.test(normalizeText(ingredientText));
}

/**
 * Finds a product's facts. The name must still match the one the facts were entered for:
 * a renamed product may be a different food, and allergens must never be guessed.
 */
export function findNutritionFacts(kitchen: Kitchen, productId: string): NutritionFacts | null {
  const product = kitchen.products[productId];
  const facts = kitchen.nutrition[productId];
  if (!product || !facts) return null;
  return normalizeText(facts.productName) === normalizeText(product.name) ? facts : null;
}

export function calculateNutrition(
  kitchen: Kitchen,
  recipe: Pick<Recipe, "ingredients">,
): RecipeNutrition {
  const nutrition: RecipeNutrition = {
    totals: { ...NO_NUTRIENTS },
    contains: {},
    checkLabelFor: {},
    readLabel: [],
    notCounted: [],
    allergensUnknown: [],
  };
  addRecipe(kitchen, recipe, 1, 0, nutrition);
  return nutrition;
}

/** Adds a recipe, and any sub recipes inside it, to a running total. */
function addRecipe(
  kitchen: Kitchen,
  recipe: Pick<Recipe, "ingredients">,
  scale: number,
  depth: number,
  nutrition: RecipeNutrition,
): void {
  for (const ingredient of recipe.ingredients) {
    const name = ingredientName(kitchen, ingredient);
    const quantity = ingredient.quantity * scale;
    const { item, unit } = ingredient;

    if (item.type === "subRecipe") {
      const subRecipe = kitchen.recipes[item.recipeId];
      if (!subRecipe || depth >= MAX_RECIPE_DEPTH) {
        addOnce(nutrition.notCounted, name);
        addOnce(nutrition.allergensUnknown, name);
        continue;
      }
      const batchQuantity = convertQuantity(quantity, unit, subRecipe.batchUnit);
      if (batchQuantity === null) addOnce(nutrition.notCounted, name);
      // Even when the amount can't convert, a scale of 0 still collects the allergens.
      const batches = batchQuantity === null ? 0 : batchQuantity / subRecipe.batchQuantity;
      addRecipe(kitchen, subRecipe, batches, depth + 1, nutrition);
      continue;
    }

    const isPlainWater = item.type !== "product" && (name === "" || isWater(name));
    if (isPlainWater) continue;

    const facts = item.type === "product" ? findNutritionFacts(kitchen, item.productId) : null;
    if (!facts) {
      addOnce(nutrition.notCounted, name);
      addOnce(nutrition.allergensUnknown, name);
      continue;
    }

    addAllergens(facts, name, nutrition);
    const grams = convertQuantity(quantity, unit, "g", kitchen.products[facts.productId]);
    if (!facts.per100Grams || grams === null) {
      addOnce(nutrition.notCounted, name);
    } else {
      addNutrients(nutrition.totals, facts.per100Grams, grams / 100);
    }
  }
}

function addAllergens(facts: NutritionFacts, name: string, nutrition: RecipeNutrition): void {
  for (const allergen of facts.contains) addOnce((nutrition.contains[allergen] ??= []), name);
  for (const allergen of facts.checkLabelFor) {
    addOnce((nutrition.checkLabelFor[allergen] ??= []), name);
  }
  if (facts.isBlend) addOnce(nutrition.readLabel, name);
}

function addNutrients(totals: NutrientAmounts, amounts: NutrientAmounts, factor: number): void {
  for (const { key } of NUTRIENT_ROWS) totals[key] += amounts[key] * factor;
}

function addOnce(names: string[], name: string): void {
  if (!names.includes(name)) names.push(name);
}

export interface AllergenSummary {
  contains: Allergen[];
  /** Possible allergens, leaving out any the recipe is already known to contain. */
  checkLabelFor: Allergen[];
  readLabel: string[];
  unknown: string[];
  /** Without ingredients, "no allergens" would be a false promise. */
  hasIngredients: boolean;
  isClear: boolean;
}

export function summarizeAllergens(
  recipe: Pick<Recipe, "ingredients">,
  nutrition: RecipeNutrition,
): AllergenSummary {
  const contains = ALLERGENS.filter((allergen) => nutrition.contains[allergen]);
  const checkLabelFor = ALLERGENS.filter(
    (allergen) => nutrition.checkLabelFor[allergen] && !nutrition.contains[allergen],
  );
  const { readLabel, allergensUnknown: unknown } = nutrition;
  const hasIngredients = recipe.ingredients.length > 0;
  const nothingFound = [contains, checkLabelFor, readLabel, unknown].every(
    (list) => list.length === 0,
  );
  return {
    contains,
    checkLabelFor,
    readLabel,
    unknown,
    hasIngredients,
    isClear: hasIngredients && nothingFound,
  };
}

export interface Serving {
  /** The share of one batch in a serving. */
  batchFraction: number;
  label: string;
}

const SERVING_UNIT_BY_FAMILY = {
  mass: "oz",
  volume: "floz",
  count: "ea",
} as const satisfies Record<string, Unit>;

/** One plate, or for a sub recipe one ounce, fluid ounce or piece. */
export function servingFor(recipe: Recipe): Serving {
  if (isPlate(recipe)) return { batchFraction: 1 / (recipe.portions || 1), label: "plate" };

  const unit = SERVING_UNIT_BY_FAMILY[unitFamily(recipe.batchUnit)];
  const servingInBatchUnit = convertQuantity(1, unit, recipe.batchUnit) ?? 0;
  return {
    batchFraction: servingInBatchUnit / recipe.batchQuantity,
    label: unit === "ea" ? "each" : unitLabel(unit),
  };
}

/** Grams keep a decimal below 10. Calories and milligrams are whole numbers. */
export function formatNutrient(value: number, unit: NutrientRow["unit"]): string {
  if (unit === "g") {
    if (value > 0 && value < 0.05) return "0 g";
    return `${value < 10 ? Number(value.toFixed(1)) : Math.round(value)} g`;
  }
  const rounded = Math.round(value).toLocaleString("en-US");
  return unit ? `${rounded} ${unit}` : rounded;
}
