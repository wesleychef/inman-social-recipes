/** Supplier prices: which offer is cheapest, which may be ordered, and what a unit costs. */

import type { Product, SupplierOffer } from "./types";
import { convertQuantity } from "./units";

export const UNKNOWN_SUPPLIER_LABEL = "Other supplier";
export const MADE_IN_HOUSE_LABEL = "Made in house";
/** Packaging and cleaning items: stocked, but never measured by the cup or piece. */
export const SUPPLIES_CATEGORY = "Supplies";

/** An offer with its price worked out per stock unit, so packs of any size compare fairly. */
export interface PricedOffer extends SupplierOffer {
  /** How many stock units one pack holds. */
  stockUnitsPerPack: number;
  pricePerStockUnit: number;
  isApproved: boolean;
}

export function supplierLabel(offer: Pick<SupplierOffer, "supplier">): string {
  return offer.supplier?.name ?? UNKNOWN_SUPPLIER_LABEL;
}

export function isOfferApproved(offer: SupplierOffer): boolean {
  if (offer.approval === "default") return offer.supplier?.isTrusted ?? false;
  return offer.approval === "approved";
}

type PriceableProduct = Pick<Product, "stockUnit" | "offers" | "gramsPerEach" | "gramsPerMl">;

/** Usable offers, cheapest first. Offers that can't convert to the stock unit are left out. */
export function priceOffers(product: PriceableProduct): PricedOffer[] {
  return product.offers
    .flatMap((offer) => {
      const stockUnitsPerPack = convertQuantity(
        offer.packQuantity,
        offer.packUnit,
        product.stockUnit,
        product,
      );
      if (!stockUnitsPerPack || stockUnitsPerPack <= 0 || offer.price <= 0) return [];
      return {
        ...offer,
        stockUnitsPerPack,
        pricePerStockUnit: offer.price / stockUnitsPerPack,
        isApproved: isOfferApproved(offer),
      };
    })
    .sort((a, b) => a.pricePerStockUnit - b.pricePerStockUnit);
}

/** The cheapest offer we are allowed to order. */
export function findBestApprovedOffer(product: PriceableProduct): PricedOffer | null {
  return priceOffers(product).find((offer) => offer.isApproved) ?? null;
}

/**
 * The offer used for costing: the cheapest approved one, or failing that the cheapest
 * known price, so recipes still show a cost while an approval is pending.
 */
export function findCostingOffer(product: PriceableProduct): PricedOffer | null {
  const offers = priceOffers(product);
  return offers.find((offer) => offer.isApproved) ?? offers[0] ?? null;
}

export function sortByName<T extends { name: string }>(items: Iterable<T>): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name));
}

export interface CategoryGroup<T> {
  category: string;
  items: T[];
}

/**
 * Groups items by category. Categories in `preferredOrder` come first, in that order.
 * The rest follow alphabetically.
 */
export function groupByCategory<T extends { category: string }>(
  items: T[],
  preferredOrder: readonly string[] = [],
): CategoryGroup<T>[] {
  const itemsByCategory = Map.groupBy(items, (item) => item.category);
  const preferred = preferredOrder.filter((category) => itemsByCategory.has(category));
  const others = [...itemsByCategory.keys()]
    .filter((category) => !preferredOrder.includes(category))
    .sort((a, b) => a.localeCompare(b));

  return [...preferred, ...others].map((category) => ({
    category,
    items: itemsByCategory.get(category) ?? [],
  }));
}
