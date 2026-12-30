/** Builds the order: what to buy, from whom, and what still needs approval. */

import { formatAmount, formatMoney } from "./format";
import {
  findBestApprovedOffer,
  priceOffers,
  type PricedOffer,
  sortByName,
  supplierLabel,
} from "./products";
import type { Kitchen, Product } from "./types";

/** Packs to order, by product id. A product that isn't listed isn't being ordered. */
export type PacksByProduct = Record<string, number>;

export interface OrderLine {
  product: Product;
  offer: PricedOffer;
  packs: number;
  total: number;
  /** A cheaper price that can't be used until someone approves it. */
  cheaperUnapprovedOffer: PricedOffer | null;
}

export interface SupplierOrder {
  supplierName: string;
  lines: OrderLine[];
  total: number;
}

/** Something we want to order, but no approved supplier sells it. */
export interface UnapprovedOrderLine {
  product: Product;
  packs: number;
  offers: PricedOffer[];
}

export interface Order {
  suppliers: SupplierOrder[];
  needsApproval: UnapprovedOrderLine[];
  itemCount: number;
  approvedTotal: number;
}

/** Splits the order by supplier, always buying from the cheapest approved one. */
export function buildOrder(kitchen: Kitchen, packsByProduct: PacksByProduct): Order {
  const lines: OrderLine[] = [];
  const needsApproval: UnapprovedOrderLine[] = [];

  for (const product of sortByName(Object.values(kitchen.products))) {
    const packs = packsByProduct[product.id] ?? 0;
    if (product.isMadeInHouse || packs <= 0) continue;

    const offer = findBestApprovedOffer(product);
    const offers = priceOffers(product);
    if (!offer) {
      needsApproval.push({ product, packs, offers });
      continue;
    }
    const cheapest = offers[0];
    lines.push({
      product,
      offer,
      packs,
      total: packs * offer.price,
      cheaperUnapprovedOffer: cheapest.isApproved ? null : cheapest,
    });
  }

  const suppliers = [...Map.groupBy(lines, (line) => supplierLabel(line.offer))].map(
    ([supplierName, supplierLines]) => ({
      supplierName,
      lines: supplierLines,
      total: sumTotals(supplierLines),
    }),
  );

  return {
    suppliers,
    needsApproval,
    itemCount: lines.length + needsApproval.length,
    approvedTotal: sumTotals(lines),
  };
}

function sumTotals(lines: OrderLine[]): number {
  return lines.reduce((sum, line) => sum + line.total, 0);
}

/** Plain text to paste into an email or a supplier's order form. */
export function orderToText(order: Order): string {
  return order.suppliers
    .map(({ supplierName, lines }) => {
      const items = lines.map(({ packs, product, offer }) => {
        const pack = formatAmount(offer.packQuantity, offer.packUnit);
        return `${packs} x ${product.name}, ${pack}, ${formatMoney(offer.price)}`;
      });
      return [supplierName, ...items].join("\n");
    })
    .join("\n\n");
}
