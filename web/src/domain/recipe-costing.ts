/** What recipes cost, what they should sell for, and how each ingredient adds up. */

import { roundTo } from "./numbers";
import { findCostingOffer, type PricedOffer } from "./products";
import { isPlate, MAX_RECIPE_DEPTH } from "./recipes";
import { type ResolvedYield, resolveTrimYield } from "./trim-yields";
import type {
  Kitchen,
  KitchenSettings,
  Product,
  Recipe,
  RecipeIngredient,
  RecipeOnlyPricing,
} from "./types";
import { convertQuantity } from "./units";

const RECIPE_ONLY_LABEL = "This recipe only";

/** The parts of a product that pricing needs. A recipe-only price can supply them too. */
export type PricedItem = Pick<
  Product,
  | "name"
  | "category"
  | "stockUnit"
  | "searchAliases"
  | "gramsPerEach"
  | "gramsPerMl"
  | "quantityOnHand"
  | "offers"
>;

/** `cost` is null when it can't be worked out: no price, or units that don't convert. */
export type IngredientCost =
  | { type: "free"; cost: 0; missingPriceCount: 0 }
  | {
      type: "subRecipe";
      subRecipe: Recipe | null;
      /** How many batches of the sub recipe this line uses. */
      batches: number | null;
      cost: number | null;
      missingPriceCount: number;
    }
  | {
      type: "product";
      product: PricedItem | null;
      isRecipeOnly: boolean;
      trimYield: ResolvedYield | null;
      /** Amount to start with, before trimming, in stock units. */
      purchaseQuantity: number | null;
      offer: PricedOffer | null;
      cost: number | null;
      missingPriceCount: 0;
    };

export interface RecipeCost {
  total: number;
  /** Ingredients left out of the total. Above zero, the real cost is higher. */
  missingPriceCount: number;
}

/** Lets a recipe-only price go through the same calculations as an inventory product. */
export function recipeOnlyPricedItem(name: string, pricing: RecipeOnlyPricing): PricedItem {
  return {
    name,
    category: pricing.category,
    stockUnit: pricing.packUnit,
    searchAliases: null,
    gramsPerEach: pricing.gramsPerEach,
    gramsPerMl: pricing.gramsPerMl,
    quantityOnHand: 0,
    offers: [
      {
        id: "recipe-only",
        supplier: { id: "recipe-only", name: RECIPE_ONLY_LABEL, isTrusted: true },
        sku: null,
        packQuantity: pricing.packQuantity,
        packUnit: pricing.packUnit,
        price: pricing.price,
        previousPrice: null,
        acknowledgedPrice: null,
        approval: "approved",
        priceUpdatedAt: null,
      },
    ],
  };
}

export function findPricedItem(kitchen: Kitchen, ingredient: RecipeIngredient): PricedItem | null {
  const { item } = ingredient;
  if (item.type === "product") return kitchen.products[item.productId] ?? null;
  if (item.type === "recipeOnly") return recipeOnlyPricedItem(item.name, item.pricing);
  return null;
}

/** Costs one ingredient line. `scale` multiplies the recipe: 2 means a double batch. */
export function costIngredient(
  kitchen: Kitchen,
  ingredient: RecipeIngredient,
  scale = 1,
  depth = 0,
): IngredientCost {
  switch (ingredient.item.type) {
    case "unpriced":
      return { type: "free", cost: 0, missingPriceCount: 0 };
    case "subRecipe":
      return costSubRecipe(kitchen, ingredient, ingredient.item.recipeId, scale, depth);
    case "product":
    case "recipeOnly":
      return costProduct(kitchen, ingredient, scale);
  }
}

function costSubRecipe(
  kitchen: Kitchen,
  ingredient: RecipeIngredient,
  subRecipeId: string,
  scale: number,
  depth: number,
): IngredientCost {
  const subRecipe = kitchen.recipes[subRecipeId] ?? null;
  const quantityInBatchUnit =
    subRecipe && depth < MAX_RECIPE_DEPTH
      ? convertQuantity(ingredient.quantity * scale, ingredient.unit, subRecipe.batchUnit)
      : null;

  if (!subRecipe || quantityInBatchUnit === null) {
    return { type: "subRecipe", subRecipe, batches: null, cost: null, missingPriceCount: 0 };
  }
  const batches = quantityInBatchUnit / subRecipe.batchQuantity;
  const { total, missingPriceCount } = costRecipe(kitchen, subRecipe, batches, depth + 1);
  return { type: "subRecipe", subRecipe, batches, cost: total, missingPriceCount };
}

function costProduct(
  kitchen: Kitchen,
  ingredient: RecipeIngredient,
  scale: number,
): IngredientCost {
  const product = findPricedItem(kitchen, ingredient);
  const trimYield = resolveTrimYield(kitchen.trimYields, ingredient.trimYield);
  const usableQuantity = product
    ? convertQuantity(ingredient.quantity * scale, ingredient.unit, product.stockUnit, product)
    : null;

  // Recipes list the trimmed amount, so buying needs more: 72% yield means dividing by 0.72.
  const purchaseQuantity =
    usableQuantity === null ? null : usableQuantity / ((trimYield?.percent ?? 100) / 100);
  const offer = product ? findCostingOffer(product) : null;

  return {
    type: "product",
    product,
    isRecipeOnly: ingredient.item.type === "recipeOnly",
    trimYield,
    purchaseQuantity,
    offer,
    cost: purchaseQuantity !== null && offer ? purchaseQuantity * offer.pricePerStockUnit : null,
    missingPriceCount: 0,
  };
}

/** Adds up a recipe. Ingredients without a price are counted, not silently skipped. */
export function costRecipe(
  kitchen: Kitchen,
  recipe: Pick<Recipe, "ingredients">,
  scale = 1,
  depth = 0,
): RecipeCost {
  return recipe.ingredients.reduce<RecipeCost>(
    (sum, ingredient) => {
      const { cost, missingPriceCount } = costIngredient(kitchen, ingredient, scale, depth);
      return {
        total: sum.total + (cost ?? 0),
        missingPriceCount: sum.missingPriceCount + missingPriceCount + (cost === null ? 1 : 0),
      };
    },
    { total: 0, missingPriceCount: 0 },
  );
}

/** Cost of one plate, or of one batch unit (such as a quart) for a sub recipe. */
export function costPerServing(kitchen: Kitchen, recipe: Recipe): RecipeCost {
  const { total, missingPriceCount } = costRecipe(kitchen, recipe);
  const servings = isPlate(recipe) ? recipe.portions || 1 : recipe.batchQuantity;
  return { total: total / servings, missingPriceCount };
}

/** Food cost as a percent of the menu price, or null when either side is unknown. */
export function foodCostPercent(cost: RecipeCost, menuPrice: number | null): number | null {
  if (!menuPrice || cost.missingPriceCount > 0) return null;
  return (cost.total / menuPrice) * 100;
}

/** A dish's own target wins over the house target. */
export function effectiveFoodCostTarget(
  recipe: Pick<Recipe, "targetFoodCostPercent">,
  settings: KitchenSettings,
): number | null {
  return recipe.targetFoodCostPercent || settings.targetFoodCostPercent;
}

/** The exact price that would hit the target. Menus use `roundUpMenuPrice` of this. */
export function priceForTarget(costPerPlate: number, targetPercent: number): number {
  return (costPerPlate / targetPercent) * 100;
}

/**
 * Rounds up to a whole dollar so the dish stays at or under its target.
 * Half a cent of slack keeps $12.001 from becoming $13.
 */
export function roundUpMenuPrice(exactPrice: number): number {
  return Math.ceil(exactPrice - 0.005);
}

/** Stored prices and stock are rounded so tiny floating point leftovers never show up. */
export function roundQuantity(quantity: number): number {
  return roundTo(quantity, 4);
}
