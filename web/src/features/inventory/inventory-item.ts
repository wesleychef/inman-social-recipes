/** What the inventory and sizes lists show for each product, worked out on the server. */

import { describeSize, type SizeStatus, sizeStatus } from "@/domain/product-size";
import {
  findCostingOffer,
  MADE_IN_HOUSE_LABEL,
  sortByName,
  supplierLabel,
} from "@/domain/products";
import { normalizeText } from "@/domain/text";
import type { Kitchen, Product } from "@/domain/types";
import type { CountLine } from "@/domain/inventory-counts";

export interface InventoryItem {
  product: Product;
  category: string;
  /** Already normalized, so searching while typing stays fast. */
  searchText: string;
  supplierNames: string[];
  pricePerStockUnit: number | null;
  /** Where the price comes from, or null when the supplier still has to be picked. */
  priceSupplier: string | null;
  priceUpdatedAt: string | null;
  /** The offer that has no supplier yet, so one can be assigned from the list. */
  unassignedOfferId: string | null;
  /** Null when it hasn't been counted in the open inventory. */
  countedQuantity: number | null;
}

export function toInventoryItems(kitchen: Kitchen, countLines: CountLine[]): InventoryItem[] {
  const countedByProduct = new Map(countLines.map((line) => [line.productId, line.quantity]));
  return sortByName(Object.values(kitchen.products)).map((product) => {
    const offer = findCostingOffer(product);
    const supplierNames = product.isMadeInHouse
      ? [MADE_IN_HOUSE_LABEL]
      : [...new Set(product.offers.map(supplierLabel))];
    const skus = product.offers.map(({ sku }) => sku ?? "");
    const isUnassigned = offer !== null && offer.supplier === null && !product.isMadeInHouse;

    return {
      product,
      category: product.category,
      searchText: normalizeText(
        [product.name, product.category, ...supplierNames, ...skus].join(" "),
      ),
      supplierNames,
      pricePerStockUnit: offer?.pricePerStockUnit ?? null,
      priceSupplier: product.isMadeInHouse ? MADE_IN_HOUSE_LABEL : (offer?.supplier?.name ?? null),
      priceUpdatedAt: product.isMadeInHouse ? null : (offer?.priceUpdatedAt ?? null),
      unassignedOfferId: isUnassigned ? offer.id : null,
      countedQuantity: countedByProduct.get(product.id) ?? null,
    };
  });
}

export interface SizeItem {
  product: Product;
  category: string;
  searchText: string;
  description: string;
  status: SizeStatus;
}

export function toSizeItems(products: Product[]): SizeItem[] {
  return sortByName(products).map((product) => ({
    product,
    category: product.category,
    searchText: normalizeText(`${product.name} ${product.category}`),
    description: describeSize(product),
    status: sizeStatus(product),
  }));
}
