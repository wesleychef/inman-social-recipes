/** Turns a product into form values, and works a new price into an existing product. */

import { findCostingOffer } from "@/domain/products";
import { pickProductSize } from "@/domain/product-size";
import type { Product, ProductSize, SupplierOffer } from "@/domain/types";
import { convertQuantity, type Unit, unitLabel } from "@/domain/units";

import type { OfferInput, ProductInput } from "./product-input";

export function toOfferInput(offer: SupplierOffer): OfferInput {
  return {
    id: offer.id,
    supplierName: offer.supplier?.name ?? "",
    packQuantity: offer.packQuantity,
    packUnit: offer.packUnit,
    price: offer.price,
    approval: offer.approval,
  };
}

export function toProductInput(product: Product): ProductInput {
  return {
    ...pickProductSize(product),
    name: product.name,
    category: product.category,
    stockUnit: product.stockUnit,
    isMadeInHouse: product.isMadeInHouse,
    offers: product.offers.map(toOfferInput),
  };
}

/** A price typed on an ingredient line, for one unit or for a whole case. */
export interface EnteredPrice {
  name: string;
  category: string;
  /** Blank when the person isn't sure who sells it. */
  supplierName: string;
  price: number;
  packQuantity: number;
  packUnit: Unit;
  size: ProductSize;
}

/** A new inventory item from a price typed on an ingredient line. */
export function newProductInput(entered: EnteredPrice): ProductInput {
  return {
    ...entered.size,
    name: entered.name,
    category: entered.category,
    stockUnit: entered.packUnit,
    isMadeInHouse: false,
    offers: [toNewOffer(entered)],
  };
}

function toNewOffer(entered: EnteredPrice): OfferInput {
  return {
    id: null,
    supplierName: entered.supplierName,
    packQuantity: entered.packQuantity,
    packUnit: entered.packUnit,
    price: entered.price,
    // Naming the supplier counts as approving it. An unknown one still has to be approved.
    approval: entered.supplierName ? "approved" : "default",
  };
}

/**
 * Updates a product with a price typed on an ingredient line. It replaces the price of the
 * same supplier, or adds the supplier if it's new. Returns an error message when the price
 * can't be compared with how the product is stocked.
 */
export function updateProductPrice(
  product: Product,
  entered: EnteredPrice,
): { input: ProductInput } | { error: string } {
  const input: ProductInput = {
    ...toProductInput(product),
    ...entered.size,
    name: entered.name,
    category: entered.category,
  };

  const canConvert = convertQuantity(1, entered.packUnit, product.stockUnit, entered.size) !== null;
  if (!canConvert && product.offers.length > 0) {
    const unit = unitLabel(product.stockUnit);
    return {
      error: `This item is stocked by the ${unit}, so its price has to be by weight, count or volume to match. Change it, or choose just this recipe.`,
    };
  }
  if (!canConvert) input.stockUnit = entered.packUnit;

  const offerToReplace = findOfferToReplace(product, entered.supplierName);
  if (!offerToReplace) {
    return { input: { ...input, offers: [...input.offers, toNewOffer(entered)] } };
  }

  const offers = input.offers.map((offer): OfferInput => {
    if (offer.id !== offerToReplace.id) return offer;
    const { supplierName, packQuantity, packUnit, price } = entered;
    return {
      ...offer,
      supplierName: supplierName || offer.supplierName,
      packQuantity,
      packUnit,
      price,
      approval: supplierName ? "approved" : offer.approval,
    };
  });
  return { input: { ...input, offers } };
}

/** The price being shown when the supplier matches it or is blank, else that supplier's own. */
function findOfferToReplace(product: Product, supplierName: string): SupplierOffer | null {
  const shownOffer = findCostingOffer(product);
  if (!supplierName || shownOffer?.supplier?.name === supplierName) return shownOffer;
  return product.offers.find((offer) => offer.supplier?.name === supplierName) ?? null;
}
