/** Reads and writes products, their supplier offers and the suppliers themselves. */

import { and, eq, inArray, notInArray, sql } from "drizzle-orm";

import { UNKNOWN_SUPPLIER_LABEL } from "@/domain/products";
import { createReadableId } from "@/domain/text";
import type { OfferApproval, Product, ProductSize, Supplier } from "@/domain/types";

import type { DatabaseSession } from "../db/client";
import { products, recipeIngredients, recipes, supplierOffers, suppliers } from "../db/schema";
import { UserFacingError } from "../errors";

type ProductRow = typeof products.$inferSelect;
type OfferRow = typeof supplierOffers.$inferSelect;

export async function fetchSuppliers(session: DatabaseSession): Promise<Supplier[]> {
  return session.select().from(suppliers).orderBy(suppliers.name);
}

/** Every product in use. Archived ones are left out unless asked for. */
export async function fetchProducts(
  session: DatabaseSession,
  { includeArchived = false } = {},
): Promise<Product[]> {
  const productRows = await session
    .select()
    .from(products)
    .where(includeArchived ? undefined : eq(products.isArchived, false));
  const offerRows = await session.select().from(supplierOffers).orderBy(supplierOffers.id);
  const supplierRows = await fetchSuppliers(session);

  const suppliersById = new Map(supplierRows.map((supplier) => [supplier.id, supplier]));
  const offersByProduct = Map.groupBy(offerRows, (offer) => offer.productId);
  return productRows.map((row) => toProduct(row, offersByProduct.get(row.id) ?? [], suppliersById));
}

function toProduct(
  { isArchived: _isArchived, ...row }: ProductRow,
  offerRows: OfferRow[],
  suppliersById: Map<string, Supplier>,
): Product {
  return {
    ...row,
    offers: offerRows.map(({ productId: _productId, supplierId, ...offer }) => ({
      ...offer,
      supplier: supplierId ? (suppliersById.get(supplierId) ?? null) : null,
    })),
  };
}

/** Finds a supplier by name, adding it if it's new. Blank or "Other supplier" gives null. */
export async function findOrCreateSupplier(
  session: DatabaseSession,
  name: string,
): Promise<string | null> {
  const trimmedName = name.trim();
  if (!trimmedName || trimmedName === UNKNOWN_SUPPLIER_LABEL) return null;

  const [existing] = await session
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(sql`lower(${suppliers.name}) = lower(${trimmedName})`);
  if (existing) return existing.id;

  const id = createReadableId(trimmedName);
  await session.insert(suppliers).values({ id, name: trimmedName });
  return id;
}

/**
 * Writes a product exactly as given, prices and history included. For loading data that is
 * already complete, such as an import. Screens use `saveProduct`, which tracks changes.
 */
export async function writeProduct(
  session: DatabaseSession,
  { offers, ...product }: Product,
  { isArchived = false } = {},
): Promise<void> {
  const row = { ...product, isArchived };
  await session.insert(products).values(row).onConflictDoUpdate({ target: products.id, set: row });

  await session.delete(supplierOffers).where(eq(supplierOffers.productId, product.id));
  for (const { supplier, ...offer } of offers) {
    if (supplier) await writeSupplier(session, supplier);
    await session
      .insert(supplierOffers)
      .values({ ...offer, productId: product.id, supplierId: supplier?.id ?? null });
  }
}

export async function writeSupplier(session: DatabaseSession, supplier: Supplier): Promise<void> {
  await session
    .insert(suppliers)
    .values(supplier)
    .onConflictDoUpdate({ target: suppliers.id, set: supplier });
}

export interface OfferToSave {
  /** Null for a new offer. An id from another product is treated as new too. */
  id: string | null;
  supplierId: string | null;
  packQuantity: number;
  packUnit: OfferRow["packUnit"];
  price: number;
  approval: OfferApproval;
}

export type ProductToSave = Omit<
  ProductRow,
  "quantityOnHand" | "isArchived" | "isSample" | "searchAliases"
>;

/**
 * Saves a product and replaces its list of offers. Price history is worked out here, so it
 * is right no matter which screen the change came from.
 */
export async function saveProduct(
  session: DatabaseSession,
  product: ProductToSave,
  offers: OfferToSave[],
): Promise<void> {
  // Editing a sample makes it yours, so "Remove samples" leaves it alone.
  const values = { ...product, isSample: false };
  await session
    .insert(products)
    .values(values)
    .onConflictDoUpdate({ target: products.id, set: values });

  const existingOffers = await session
    .select()
    .from(supplierOffers)
    .where(eq(supplierOffers.productId, product.id));
  const existingById = new Map(existingOffers.map((offer) => [offer.id, offer]));

  const keptIds = offers.flatMap(({ id }) => (id && existingById.has(id) ? [id] : []));
  await session
    .delete(supplierOffers)
    .where(
      and(
        eq(supplierOffers.productId, product.id),
        keptIds.length > 0 ? notInArray(supplierOffers.id, keptIds) : undefined,
      ),
    );

  for (const { id, ...values } of offers) {
    const existing = id ? existingById.get(id) : undefined;
    const row = { ...values, ...priceHistory(values, existing) };
    if (existing) {
      await session.update(supplierOffers).set(row).where(eq(supplierOffers.id, existing.id));
    } else {
      await session
        .insert(supplierOffers)
        .values({ ...row, id: createReadableId(product.name), productId: product.id });
    }
  }
}

/**
 * Remembers the old price when a price changes, which is what price alerts compare with.
 * If the pack changed too, the old price is dropped: $20 for 10 lb and $90 for 50 lb can't
 * be compared, and would raise a false alert.
 */
function priceHistory(
  offer: Omit<OfferToSave, "id">,
  existing: OfferRow | undefined,
): Partial<Pick<OfferRow, "previousPrice" | "priceUpdatedAt">> {
  const now = new Date().toISOString();
  if (!existing) return { priceUpdatedAt: now };

  const isSamePack =
    existing.packQuantity === offer.packQuantity && existing.packUnit === offer.packUnit;
  if (!isSamePack) return { previousPrice: null, priceUpdatedAt: now };
  if (existing.price === offer.price) return {};
  return { previousPrice: existing.price, priceUpdatedAt: now };
}

export async function updateProductSize(
  session: DatabaseSession,
  productId: string,
  size: ProductSize,
): Promise<void> {
  await session.update(products).set(size).where(eq(products.id, productId));
}

export async function setProductArchived(
  session: DatabaseSession,
  productId: string,
  isArchived: boolean,
): Promise<void> {
  if (isArchived) await assertProductIsUnused(session, productId);
  await session.update(products).set({ isArchived }).where(eq(products.id, productId));
}

export async function deleteProduct(session: DatabaseSession, productId: string): Promise<void> {
  await assertProductIsUnused(session, productId);
  await session.delete(products).where(eq(products.id, productId));
}

async function assertProductIsUnused(session: DatabaseSession, productId: string): Promise<void> {
  const users = await session
    .selectDistinct({ name: recipes.name })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .where(eq(recipeIngredients.productId, productId));
  if (users.length === 0) return;
  const names = users.map((recipe) => recipe.name).join(", ");
  throw new UserFacingError(`Still used in ${names}. Take it out of there first.`);
}

export async function setQuantityOnHand(
  session: DatabaseSession,
  productId: string,
  quantityOnHand: number,
): Promise<void> {
  await session.update(products).set({ quantityOnHand }).where(eq(products.id, productId));
}

type OfferUpdate = { id: string } & Partial<
  Pick<OfferRow, "supplierId" | "approval" | "acknowledgedPrice">
>;

/** Changes a few fields on many offers, for approvals and for marking alerts as seen. */
export async function updateOffers(
  session: DatabaseSession,
  updates: OfferUpdate[],
): Promise<void> {
  for (const { id, ...values } of updates) {
    await session.update(supplierOffers).set(values).where(eq(supplierOffers.id, id));
  }
}

export async function deleteProducts(
  session: DatabaseSession,
  productIds: string[],
): Promise<void> {
  if (productIds.length > 0) {
    await session.delete(products).where(inArray(products.id, productIds));
  }
}
