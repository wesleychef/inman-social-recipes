/**
 * The shapes the whole app works with. These describe the kitchen, not the database:
 * `src/server/kitchen/load-kitchen.ts` turns table rows into these.
 */

import type { Unit, UnitWeights } from "./units";

// ---------------------------------------------------------------------------
// Products and what suppliers charge for them
// ---------------------------------------------------------------------------

export interface Supplier {
  id: string;
  name: string;
  /** Offers from a trusted supplier can be ordered without approving each one. */
  isTrusted: boolean;
}

/** "default" means nobody has decided, so the supplier's trusted setting applies. */
export const OFFER_APPROVALS = ["default", "approved", "rejected"] as const;
export type OfferApproval = (typeof OFFER_APPROVALS)[number];

export interface SupplierOffer {
  id: string;
  /** Null when the price was entered without saying who sells it. */
  supplier: Supplier | null;
  sku: string | null;
  packQuantity: number;
  packUnit: Unit;
  price: number;
  /** Price before the last change, for the same pack. Drives price alerts. */
  previousPrice: number | null;
  /** The price a manager last marked as seen. An alert stays quiet until it changes again. */
  acknowledgedPrice: number | null;
  approval: OfferApproval;
  priceUpdatedAt: string | null;
}

/** Where a product's weight came from, so people know how far to trust it. */
export const WEIGHT_SOURCES = [
  "pack_size",
  "supplier_chart",
  "standard",
  "estimate",
  "manual",
] as const;
export type WeightSource = (typeof WEIGHT_SOURCES)[number];

/** How a person prefers to enter the size of one piece: "24 per case", "6 oz each". */
export const EACH_SIZE_FORMATS = [
  "per_pound",
  "per_case",
  "oz",
  "g",
  "lb",
  "floz",
  "qt",
  "gal",
  "l",
] as const;
export type EachSizeFormat = (typeof EACH_SIZE_FORMATS)[number];

export const CUP_WEIGHT_UNITS = ["oz", "g"] as const;
export type CupWeightUnit = (typeof CUP_WEIGHT_UNITS)[number];

export interface ProductSize extends UnitWeights {
  gramsPerEach: number | null;
  gramsPerMl: number | null;
  eachWeightSource: WeightSource | null;
  cupWeightSource: WeightSource | null;
  eachSizeFormat: EachSizeFormat | null;
  cupWeightUnit: CupWeightUnit;
}

export interface Product extends ProductSize {
  id: string;
  name: string;
  category: string;
  /** The unit it is counted and priced in. */
  stockUnit: Unit;
  /** Other names people search for, such as "scallions" for green onions. */
  searchAliases: string | null;
  quantityOnHand: number;
  /** Made in our kitchen: counted in inventory but never ordered. */
  isMadeInHouse: boolean;
  /** Invented demo data, labelled as such on screen. */
  isSample: boolean;
  offers: SupplierOffer[];
}

// ---------------------------------------------------------------------------
// Trim yields: how much of a product is left after peeling, boning or trimming
// ---------------------------------------------------------------------------

export const YIELD_SOURCES = [
  "usda_food_buying_guide",
  "usda_food_database",
  "alaska_sea_grant",
  "cutting_example",
  "fish_yield_chart",
] as const;
export type YieldSource = (typeof YIELD_SOURCES)[number];

export interface TrimYield {
  id: string;
  foodName: string;
  /** How the food is prepared, such as "Peeled and pitted, diced". */
  name: string;
  percent: number;
  source: YieldSource;
}

export interface YieldFood {
  name: string;
  /** Word groups that identify the food in a product name, already normalized. */
  keywords: string[][];
  yields: TrimYield[];
}

/** The yield picked for one ingredient. No choice means it is used as purchased. */
export type TrimYieldChoice =
  { type: "standard"; trimYieldId: string } | { type: "custom"; percent: number };

// ---------------------------------------------------------------------------
// Recipes
// ---------------------------------------------------------------------------

/** A "plate" goes to a guest. A "sub" recipe is a batch used inside other recipes. */
export const RECIPE_KINDS = ["plate", "sub"] as const;
export type RecipeKind = (typeof RECIPE_KINDS)[number];

/** A price typed for one recipe only, without adding the item to inventory. */
export interface RecipeOnlyPricing extends ProductSize {
  price: number;
  packQuantity: number;
  packUnit: Unit;
  category: string;
  supplierName: string | null;
}

/** What an ingredient line points at. */
export type IngredientItem =
  | { type: "product"; productId: string }
  | { type: "subRecipe"; recipeId: string }
  | { type: "recipeOnly"; name: string; pricing: RecipeOnlyPricing }
  /** Plain text such as "water", which costs nothing. */
  | { type: "unpriced"; name: string };

export interface RecipeIngredient {
  item: IngredientItem;
  /** The amount after trimming, for the recipe's own batch size. */
  quantity: number;
  unit: Unit;
  trimYield: TrimYieldChoice | null;
}

export interface Recipe {
  id: string;
  name: string;
  kind: RecipeKind;
  /** The menu or prep section it is filed under. */
  category: string;
  /** What one batch makes. For a plate this is the number of plates. */
  batchQuantity: number;
  batchUnit: Unit;
  portions: number;
  menuPrice: number | null;
  /** This dish's own target. Null follows the house target. */
  targetFoodCostPercent: number | null;
  isOnMenu: boolean;
  steps: string[];
  isSample: boolean;
  ingredients: RecipeIngredient[];
}

// ---------------------------------------------------------------------------
// Nutrition and allergens
// ---------------------------------------------------------------------------

export const ALLERGENS = [
  "milk",
  "eggs",
  "fish",
  "shellfish",
  "tree_nuts",
  "peanuts",
  "wheat",
  "soy",
  "sesame",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export interface NutrientAmounts {
  calories: number;
  protein: number;
  fat: number;
  saturatedFat: number;
  carbs: number;
  sugar: number;
  fiber: number;
  sodium: number;
}

/**
 * What still has to be read off the package:
 * - "none": a plain food, nothing to check
 * - "allergens": nobody has checked its label for the common allergens
 * - "ingredients": common allergens are known, but not every other ingredient is
 */
export const LABEL_REVIEWS = ["none", "allergens", "ingredients"] as const;
export type LabelReview = (typeof LABEL_REVIEWS)[number];

export interface NutritionFacts {
  productId: string;
  /** The name when the figures were entered. A renamed product stops matching on purpose. */
  productName: string;
  contains: Allergen[];
  checkLabelFor: Allergen[];
  /** A blend or sauce whose label must be read before trusting any allergen answer. */
  isBlend: boolean;
  labelReview: LabelReview;
  source: string | null;
  isCloseMatch: boolean;
  /** Null when only allergens are known. */
  per100Grams: NutrientAmounts | null;
}

// ---------------------------------------------------------------------------
// Settings and the kitchen as a whole
// ---------------------------------------------------------------------------

export interface PriceAlertLimits {
  /** Alert when an ordinary item moves by at least this percent. */
  changePercent: number;
  /** The tighter limit used for expensive items. */
  expensiveChangePercent: number;
  /** A pack at or over this price counts as expensive. */
  expensivePackPrice: number;
  /** Meat and seafood at or over this price per pound also count as expensive. */
  expensivePricePerPound: number;
}

export interface KitchenSettings {
  /** House target for new dishes and dishes without their own. */
  targetFoodCostPercent: number | null;
  priceAlertLimits: PriceAlertLimits;
}

/**
 * Everything the calculations need, keyed by id.
 * It is plain data, so the server can hand it to browser components as is.
 */
export interface Kitchen {
  recipes: Record<string, Recipe>;
  products: Record<string, Product>;
  nutrition: Record<string, NutritionFacts>;
  yieldFoods: YieldFood[];
  trimYields: Record<string, TrimYield>;
  settings: KitchenSettings;
}
