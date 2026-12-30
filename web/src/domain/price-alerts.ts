/** Flags supplier prices that moved enough for a manager to look at. */

import { sortByName } from "./products";
import { isPlate, recipeContains } from "./recipes";
import type { Kitchen, PriceAlertLimits, Product, SupplierOffer } from "./types";
import { convertQuantity } from "./units";

export const DEFAULT_PRICE_ALERT_LIMITS: PriceAlertLimits = {
  changePercent: 5,
  expensiveChangePercent: 2,
  expensivePackPrice: 100,
  expensivePricePerPound: 10,
};

/** Categories where a small price move costs the most. */
const PREMIUM_CATEGORY_PATTERN = /meat|seafood/i;
/** Keeps a move of exactly 5% from being lost to floating point rounding. */
const ROUNDING_SLACK = 1e-9;

export interface PriceAlert {
  product: Product;
  offer: SupplierOffer;
  previousPrice: number;
  /** Positive when the price went up. */
  changePercent: number;
  isExpensive: boolean;
}

/** Price moves past the limits that nobody has marked as seen, biggest increase first. */
export function findPriceAlerts(kitchen: Kitchen): PriceAlert[] {
  const limits = kitchen.settings.priceAlertLimits;
  const orderedProducts = Object.values(kitchen.products).filter(
    (product) => !product.isMadeInHouse,
  );

  return sortByName(orderedProducts)
    .flatMap((product) =>
      product.offers.flatMap((offer) => checkOffer(product, offer, limits) ?? []),
    )
    .sort((a, b) => b.changePercent - a.changePercent);
}

function checkOffer(
  product: Product,
  offer: SupplierOffer,
  limits: PriceAlertLimits,
): PriceAlert | null {
  const { previousPrice, price, acknowledgedPrice } = offer;
  if (!previousPrice || previousPrice <= 0 || acknowledgedPrice === price) return null;

  const changePercent = ((price - previousPrice) / previousPrice) * 100;
  const isExpensive = isExpensiveOffer(product, offer, limits);
  const limit = isExpensive ? limits.expensiveChangePercent : limits.changePercent;
  if (Math.abs(changePercent) + ROUNDING_SLACK < limit) return null;
  return { product, offer, previousPrice, changePercent, isExpensive };
}

function isExpensiveOffer(
  product: Product,
  offer: SupplierOffer,
  limits: PriceAlertLimits,
): boolean {
  if (offer.price >= limits.expensivePackPrice) return true;
  if (!PREMIUM_CATEGORY_PATTERN.test(product.category)) return false;
  const pounds = convertQuantity(offer.packQuantity, offer.packUnit, "lb", product);
  return Boolean(pounds) && offer.price / Number(pounds) >= limits.expensivePricePerPound;
}

/** How many plates a product ends up on, directly or through sub recipes. */
export function countPlatesUsingProduct(kitchen: Kitchen, productId: string): number {
  const recipes = Object.values(kitchen.recipes);
  const usesProductDirectly = recipes.filter((recipe) =>
    recipe.ingredients.some(({ item }) => item.type === "product" && item.productId === productId),
  );
  return recipes.filter(
    (recipe) =>
      isPlate(recipe) &&
      usesProductDirectly.some(
        (user) => user.id === recipe.id || recipeContains(kitchen, recipe.id, user.id),
      ),
  ).length;
}
