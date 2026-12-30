"use server";

/** Changes to products: details, prices, sizes and supplier approval. */

import { z } from "zod";

import { createReadableId } from "@/domain/text";
import {
  OFFER_APPROVALS,
  type OfferApproval,
  type Product,
  type ProductSize,
} from "@/domain/types";
import type { ActionResult } from "@/lib/action-result";
import { parseInput, runKitchenAction } from "@/server/kitchen-action";
import {
  deleteProduct as removeProduct,
  fetchProducts,
  findOrCreateSupplier,
  type OfferToSave,
  saveProduct as writeProductChanges,
  setProductArchived as writeArchived,
  updateOffers,
  updateProductSize,
} from "@/server/repositories/products";

import { type ProductInput, productInputSchema, productSizeSchema } from "./product-input";

const productIdSchema = z.string().min(1);

/** Adds a product, or changes one when given its id. */
export async function saveProduct(
  input: ProductInput,
  productId: string | null,
): Promise<ActionResult<{ product: Product }>> {
  return runKitchenAction(async (transaction) => {
    const { offers, ...values } = parseInput(productInputSchema, input);
    const id = productId ?? createReadableId(values.name);

    const offersToSave: OfferToSave[] = [];
    for (const { supplierName, ...offer } of offers) {
      const supplierId = await findOrCreateSupplier(transaction, supplierName);
      offersToSave.push({ ...offer, supplierId });
    }

    await writeProductChanges(transaction, { ...values, id }, offersToSave);
    const products = await fetchProducts(transaction);
    const product = products.find((candidate) => candidate.id === id);
    if (!product) throw new Error(`Product ${id} was saved but can't be read back`);
    return { message: `${product.name} saved`, data: { product } };
  });
}

export async function setProductSize(productId: string, size: ProductSize): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const id = parseInput(productIdSchema, productId);
    await updateProductSize(transaction, id, parseInput(productSizeSchema, size));
    return { message: "Size saved", data: undefined };
  });
}

/** Hides a product nobody uses anymore, keeping its prices in case it comes back. */
export async function setProductArchived(
  productId: string,
  isArchived: boolean,
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const id = parseInput(productIdSchema, productId);
    await writeArchived(transaction, id, parseInput(z.boolean(), isArchived));
    const message = isArchived ? "Taken off your list" : "Back on your list";
    return { message, data: undefined };
  });
}

export async function deleteProduct(productId: string): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    await removeProduct(transaction, parseInput(productIdSchema, productId));
    return { message: "Product deleted", data: undefined };
  });
}

const offerApprovalsSchema = z.array(
  z.object({ offerId: z.string(), approval: z.enum(OFFER_APPROVALS) }),
);

/** Approves offers, or puts back earlier approvals when undoing. */
export async function setOfferApprovals(
  changes: { offerId: string; approval: OfferApproval }[],
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const updates = parseInput(offerApprovalsSchema, changes);
    await updateOffers(
      transaction,
      updates.map(({ offerId, approval }) => ({ id: offerId, approval })),
    );
    const message = updates.length === 1 ? "Supplier approved" : `${updates.length} items approved`;
    return { message, data: undefined };
  });
}

const supplierAssignmentSchema = z.object({
  offerId: z.string(),
  supplierId: z.string().nullable(),
  approval: z.enum(OFFER_APPROVALS),
});

/** Names the supplier for a price that was entered without one. */
export async function assignSupplier(
  assignment: z.infer<typeof supplierAssignmentSchema>,
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const { offerId, ...values } = parseInput(supplierAssignmentSchema, assignment);
    await updateOffers(transaction, [{ id: offerId, ...values }]);
    return { message: "Supplier saved", data: undefined };
  });
}
