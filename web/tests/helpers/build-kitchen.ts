/** Small, readable kitchens for tests. Each test spells out only what it cares about. */

import { DEFAULT_PRICE_ALERT_LIMITS } from "@/domain/price-alerts";
import { UNKNOWN_SIZE } from "@/domain/product-size";
import type {
  Kitchen,
  NutritionFacts,
  Product,
  Recipe,
  RecipeIngredient,
  SupplierOffer,
  TrimYieldChoice,
} from "@/domain/types";
import type { Unit } from "@/domain/units";

export const trustedSupplier = { id: "harbor", name: "Harbor Foodservice", isTrusted: true };
export const newSupplier = { id: "bayside", name: "Bayside Seafood", isTrusted: false };

export function buildOffer(values: Partial<SupplierOffer> = {}): SupplierOffer {
  return {
    id: "offer",
    supplier: trustedSupplier,
    sku: null,
    packQuantity: 1,
    packUnit: "lb",
    price: 1,
    previousPrice: null,
    acknowledgedPrice: null,
    approval: "default",
    priceUpdatedAt: null,
    ...values,
  };
}

export function buildProduct(values: Partial<Product> & Pick<Product, "id">): Product {
  return {
    ...UNKNOWN_SIZE,
    name: values.id,
    category: "Dry goods",
    stockUnit: "lb",
    searchAliases: null,
    quantityOnHand: 0,
    isMadeInHouse: false,
    isSample: false,
    offers: [],
    ...values,
  };
}

export function buildRecipe(values: Partial<Recipe> & Pick<Recipe, "id">): Recipe {
  return {
    name: values.id,
    kind: "plate",
    category: "Mains",
    batchQuantity: 1,
    batchUnit: "ea",
    portions: 1,
    menuPrice: null,
    targetFoodCostPercent: null,
    isOnMenu: true,
    steps: [],
    isSample: false,
    ingredients: [],
    ...values,
  };
}

export function productLine(
  productId: string,
  quantity: number,
  unit: Unit,
  trimYield: TrimYieldChoice | null = null,
): RecipeIngredient {
  return { item: { type: "product", productId }, quantity, unit, trimYield };
}

export function subRecipeLine(recipeId: string, quantity: number, unit: Unit): RecipeIngredient {
  return { item: { type: "subRecipe", recipeId }, quantity, unit, trimYield: null };
}

export function unpricedLine(name: string): RecipeIngredient {
  return { item: { type: "unpriced", name }, quantity: 1, unit: "cup", trimYield: null };
}

export function buildFacts(
  values: Partial<NutritionFacts> & Pick<NutritionFacts, "productId">,
): NutritionFacts {
  return {
    productName: values.productId,
    contains: [],
    checkLabelFor: [],
    isBlend: false,
    labelReview: "none",
    source: null,
    isCloseMatch: false,
    per100Grams: null,
    ...values,
  };
}

export function buildKitchen({
  products = [],
  recipes = [],
  nutrition = [],
  ...rest
}: {
  products?: Product[];
  recipes?: Recipe[];
  nutrition?: NutritionFacts[];
} & Partial<Pick<Kitchen, "yieldFoods" | "trimYields" | "settings">> = {}): Kitchen {
  return {
    products: Object.fromEntries(products.map((product) => [product.id, product])),
    recipes: Object.fromEntries(recipes.map((recipe) => [recipe.id, recipe])),
    nutrition: Object.fromEntries(nutrition.map((facts) => [facts.productId, facts])),
    yieldFoods: [],
    trimYields: {},
    settings: {
      targetFoodCostPercent: null,
      priceAlertLimits: DEFAULT_PRICE_ALERT_LIMITS,
    },
    ...rest,
  };
}
