/**
 * The format of the original app's database, and how each part becomes ours.
 *
 * The original stored short field names (`gEach`, `cq`) in loose documents. This file is the
 * only place that knows them. Once everyone has moved over, it can be deleted.
 */

import { findBestApprovedOffer } from "@/domain/products";
import { DEFAULT_PRICE_ALERT_LIMITS } from "@/domain/price-alerts";
import type { CountLine, CountStatus } from "@/domain/inventory-counts";
import type { PacksByProduct } from "@/domain/ordering";
import { UNKNOWN_SIZE } from "@/domain/product-size";
import { MISSING_PRODUCT_NAME } from "@/domain/recipes";
import { slugify } from "@/domain/text";
import type {
  EachSizeFormat,
  IngredientItem,
  KitchenSettings,
  OfferApproval,
  Product,
  ProductSize,
  Recipe,
  RecipeIngredient,
  Supplier,
  TrimYieldChoice,
  WeightSource,
} from "@/domain/types";
import type { Unit } from "@/domain/units";

// ---------------------------------------------------------------------------
// The original documents
// ---------------------------------------------------------------------------

interface ArtifactSize {
  gEach?: number;
  gPerMl?: number;
  em?: string;
  cu?: "oz" | "g";
  est?: { e?: string; c?: string };
}

interface ArtifactOffer {
  vendor: string;
  sku?: string;
  packQty: number;
  packUnit: Unit;
  price: number;
  prev?: number;
  seen?: number;
  updated?: number;
  approved?: boolean;
  /** Someone said no to this supplier. */
  no?: boolean;
}

interface ArtifactProduct extends ArtifactSize {
  name: string;
  cat?: string;
  unit: Unit;
  aka?: string;
  onHand?: number;
  prep?: boolean;
  off?: boolean;
  sample?: boolean;
  offers?: Record<string, ArtifactOffer>;
  /** The open inventory this was counted in, and the amount. */
  cnt?: string;
  cq?: number;
}

interface ArtifactIngredient {
  pid?: string;
  rid?: string;
  name?: string;
  qty: number;
  unit: Unit;
  /** A yield id, or "=72" for a typed percent. */
  form?: string;
  pr?: ArtifactSize & { price: number; qty: number; unit: Unit; cat?: string; vendor?: string };
}

interface ArtifactRecipe {
  name: string;
  kind?: "plate" | "sub";
  cat: string;
  yQty?: number;
  yUnit?: Unit;
  portions?: number;
  price?: number;
  fc?: number;
  active?: boolean;
  sample?: boolean;
  steps?: string[];
  ings?: ArtifactIngredient[];
}

interface ArtifactCount {
  date: string;
  status: CountStatus;
  note?: string;
  openedAt?: number;
  closedAt?: number;
  canceledAt?: number;
  /** Frozen lines of a closed count: name, category, unit, quantity, price and vendor. */
  items?: Record<
    string,
    { n: string; c: string; u: Unit; q: number | null; p: number | null; v: string }
  >;
  /** What had been counted when it was canceled. */
  got?: Record<string, number>;
}

interface ArtifactHistoryEntry {
  type: "deleted" | "version";
  rid: string;
  at: number;
  quick?: boolean;
  recipe: ArtifactRecipe;
}

/** One object per collection, with documents keyed by id. */
export interface ArtifactExport {
  products?: Record<string, ArtifactProduct>;
  recipes?: Record<string, ArtifactRecipe>;
  order?: Record<string, { packs?: number; plan?: number }>;
  counts?: Record<string, ArtifactCount>;
  trash?: Record<string, ArtifactHistoryEntry>;
  settings?: {
    suppliers?: { list?: string[] };
    pricing?: { target?: number };
    alerts?: { pct?: number; hi?: number; pack?: number; lb?: number };
  };
}

// ---------------------------------------------------------------------------
// The converted kitchen
// ---------------------------------------------------------------------------

export interface ConvertedCount {
  id: string;
  date: string;
  status: CountStatus;
  note: string | null;
  openedAt: string | null;
  closedAt: string | null;
  canceledAt: string | null;
  lines: CountLine[];
}

export interface ConvertedHistoryEntry {
  id: string;
  recipeId: string;
  reason: "deleted" | "changed";
  isQuickEdit: boolean;
  createdAt: string;
  recipe: Recipe;
}

export interface ConvertedKitchen {
  suppliers: Supplier[];
  products: { product: Product; isArchived: boolean }[];
  recipes: Recipe[];
  history: ConvertedHistoryEntry[];
  counts: ConvertedCount[];
  packsByProduct: PacksByProduct;
  settings: KitchenSettings;
  /** Anything that couldn't be carried over exactly, for a person to look at. */
  warnings: string[];
}

const UNKNOWN_SUPPLIER = "Other supplier";
const WEIGHT_SOURCES: Record<string, WeightSource> = {
  p: "pack_size",
  u: "supplier_chart",
  s: "standard",
  g: "estimate",
  you: "manual",
};
const EACH_SIZE_FORMATS: Record<string, EachSizeFormat> = { plb: "per_pound", pc: "per_case" };

/** Converts a whole export. `trimYieldIds` are the yields that exist, to catch unknown ones. */
export function convertArtifactExport(
  source: ArtifactExport,
  trimYieldIds: Set<string>,
): ConvertedKitchen {
  const warnings: string[] = [];
  const suppliers = convertSuppliers(source);
  const suppliersByName = new Map(suppliers.map((supplier) => [supplier.name, supplier]));

  const products = Object.entries(source.products ?? {}).map(([id, document]) => ({
    product: convertProduct(id, document, suppliersByName),
    isArchived: Boolean(document.off),
  }));
  const productsById = new Map(products.map(({ product }) => [product.id, product]));

  const convertOne = (id: string, document: ArtifactRecipe) =>
    convertRecipe(id, document, { trimYieldIds, source, warnings });

  return {
    suppliers,
    products,
    recipes: Object.entries(source.recipes ?? {}).map(([id, document]) => convertOne(id, document)),
    history: Object.entries(source.trash ?? {}).map(([id, entry]) => ({
      id,
      recipeId: entry.rid,
      reason: entry.type === "deleted" ? "deleted" : "changed",
      isQuickEdit: Boolean(entry.quick),
      createdAt: toIsoDate(entry.at) ?? new Date().toISOString(),
      recipe: convertOne(entry.rid, entry.recipe),
    })),
    counts: Object.entries(source.counts ?? {}).map(([id, document]) =>
      convertCount(id, document, source.products ?? {}),
    ),
    packsByProduct: convertOrder(source, productsById),
    settings: convertSettings(source),
    warnings,
  };
}

function convertSuppliers(source: ArtifactExport): Supplier[] {
  const trustedNames = new Set(source.settings?.suppliers?.list ?? []);
  const offerNames = Object.values(source.products ?? {}).flatMap((product) =>
    Object.values(product.offers ?? {}).map((offer) => offer.vendor),
  );
  return [...new Set([...trustedNames, ...offerNames])]
    .filter((name) => name && name !== UNKNOWN_SUPPLIER)
    .map((name) => ({ id: slugify(name), name, isTrusted: trustedNames.has(name) }));
}

function convertSize(document: ArtifactSize): ProductSize {
  const format = document.em ? (EACH_SIZE_FORMATS[document.em] ?? document.em) : null;
  return {
    ...UNKNOWN_SIZE,
    gramsPerEach: document.gEach ?? null,
    gramsPerMl: document.gPerMl ?? null,
    eachWeightSource: WEIGHT_SOURCES[document.est?.e ?? ""] ?? null,
    cupWeightSource: WEIGHT_SOURCES[document.est?.c ?? ""] ?? null,
    eachSizeFormat: format as EachSizeFormat | null,
    cupWeightUnit: document.cu ?? "oz",
  };
}

function convertApproval(offer: ArtifactOffer): OfferApproval {
  if (offer.approved) return "approved";
  return offer.no ? "rejected" : "default";
}

function convertProduct(
  id: string,
  document: ArtifactProduct,
  suppliersByName: Map<string, Supplier>,
): Product {
  return {
    ...convertSize(document),
    id,
    name: document.name,
    category: document.cat || "Other",
    stockUnit: document.unit,
    searchAliases: document.aka ?? null,
    quantityOnHand: document.onHand ?? 0,
    isMadeInHouse: Boolean(document.prep),
    isSample: Boolean(document.sample),
    offers: Object.entries(document.offers ?? {}).map(([key, offer]) => ({
      // Offer keys were only unique within a product.
      id: `${id}-${key}`,
      supplier: suppliersByName.get(offer.vendor) ?? null,
      sku: offer.sku ?? null,
      packQuantity: offer.packQty,
      packUnit: offer.packUnit,
      price: offer.price,
      previousPrice: offer.prev ?? null,
      acknowledgedPrice: offer.seen ?? null,
      approval: convertApproval(offer),
      priceUpdatedAt: toIsoDate(offer.updated),
    })),
  };
}

interface RecipeConversion {
  trimYieldIds: Set<string>;
  source: ArtifactExport;
  warnings: string[];
}

function convertRecipe(id: string, document: ArtifactRecipe, conversion: RecipeConversion): Recipe {
  // Older recipes had no kind. Mains were the only plates back then.
  const kind = document.kind ?? (document.cat === "Mains" ? "plate" : "sub");
  const portions = document.portions || 1;
  return {
    id,
    name: document.name,
    kind,
    category: document.cat,
    batchQuantity: document.yQty || (kind === "plate" ? portions : 1),
    batchUnit: document.yUnit ?? "ea",
    portions,
    menuPrice: document.price || null,
    targetFoodCostPercent: document.fc || null,
    isOnMenu: document.active !== false,
    steps: document.steps ?? [],
    isSample: Boolean(document.sample),
    ingredients: (document.ings ?? []).map((ingredient) =>
      convertIngredient(document.name, ingredient, conversion),
    ),
  };
}

function convertIngredient(
  recipeName: string,
  ingredient: ArtifactIngredient,
  { trimYieldIds, source, warnings }: RecipeConversion,
): RecipeIngredient {
  const item = convertIngredientItem(ingredient, source);
  if (item.type === "unpriced" && item.name === MISSING_PRODUCT_NAME) {
    warnings.push(`${recipeName}: an ingredient points at something that no longer exists.`);
  }
  const trimYield = convertTrimYield(ingredient.form);
  const isKnownYield = trimYield?.type !== "standard" || trimYieldIds.has(trimYield.trimYieldId);
  if (!isKnownYield) {
    warnings.push(`${recipeName}: the yield "${ingredient.form}" isn't known, so it was dropped.`);
  }
  return {
    item,
    quantity: ingredient.qty,
    unit: ingredient.unit,
    trimYield: isKnownYield ? trimYield : null,
  };
}

function convertIngredientItem(
  { pid, rid, name, pr }: ArtifactIngredient,
  source: ArtifactExport,
): IngredientItem {
  if (pid && source.products?.[pid]) return { type: "product", productId: pid };
  if (rid && source.recipes?.[rid]) return { type: "subRecipe", recipeId: rid };
  if (pid || rid || !name) return { type: "unpriced", name: MISSING_PRODUCT_NAME };
  if (!pr) return { type: "unpriced", name };
  return {
    type: "recipeOnly",
    name,
    pricing: {
      ...convertSize(pr),
      price: pr.price,
      packQuantity: pr.qty,
      packUnit: pr.unit,
      category: pr.cat || "Other",
      supplierName: pr.vendor ?? null,
    },
  };
}

function convertTrimYield(form: string | undefined): TrimYieldChoice | null {
  if (!form) return null;
  if (form.startsWith("=")) return { type: "custom", percent: Number(form.slice(1)) };
  return { type: "standard", trimYieldId: form };
}

/** The original kept counts in three places, depending on the status of the inventory. */
function convertCount(
  id: string,
  document: ArtifactCount,
  products: Record<string, ArtifactProduct>,
): ConvertedCount {
  const toLine = (productId: string, quantity: number | null): CountLine => ({
    productId,
    productName: products[productId]?.name ?? MISSING_PRODUCT_NAME,
    category: products[productId]?.cat || "Other",
    unit: products[productId]?.unit ?? "ea",
    supplierName: "",
    quantity,
    unitPrice: null,
  });

  const frozenLines = Object.entries(document.items ?? {}).map(([productId, line]) => ({
    productId,
    productName: line.n,
    category: line.c || "Other",
    unit: line.u,
    supplierName: line.v,
    quantity: line.q,
    unitPrice: line.p,
  }));
  const canceledLines = Object.entries(document.got ?? {}).map(([productId, quantity]) =>
    toLine(productId, quantity),
  );
  const openLines = Object.entries(products)
    .filter(([, product]) => document.status === "open" && product.cnt === id)
    .map(([productId, product]) => toLine(productId, product.cq ?? 0));

  return {
    id,
    date: document.date,
    status: document.status,
    note: document.note ?? null,
    openedAt: toIsoDate(document.openedAt),
    closedAt: toIsoDate(document.closedAt),
    canceledAt: toIsoDate(document.canceledAt),
    lines: [...frozenLines, ...canceledLines, ...openLines],
  };
}

/** An order line could hold packs, or a planned amount that packs were worked out from. */
function convertOrder(source: ArtifactExport, products: Map<string, Product>): PacksByProduct {
  const packsByProduct: PacksByProduct = {};
  for (const [productId, { packs, plan = 0 }] of Object.entries(source.order ?? {})) {
    const product = products.get(productId);
    if (!product) continue;
    const unitsPerPack = findBestApprovedOffer(product)?.stockUnitsPerPack;
    const plannedPacks = unitsPerPack ? Math.ceil(plan / unitsPerPack - 1e-6) : 0;
    const packsToOrder = packs ?? plannedPacks;
    if (packsToOrder > 0) packsByProduct[productId] = packsToOrder;
  }
  return packsByProduct;
}

function convertSettings({ settings }: ArtifactExport): KitchenSettings {
  const alerts = settings?.alerts;
  return {
    targetFoodCostPercent: settings?.pricing?.target || null,
    priceAlertLimits: {
      changePercent: alerts?.pct ?? DEFAULT_PRICE_ALERT_LIMITS.changePercent,
      expensiveChangePercent: alerts?.hi ?? DEFAULT_PRICE_ALERT_LIMITS.expensiveChangePercent,
      expensivePackPrice: alerts?.pack ?? DEFAULT_PRICE_ALERT_LIMITS.expensivePackPrice,
      expensivePricePerPound: alerts?.lb ?? DEFAULT_PRICE_ALERT_LIMITS.expensivePricePerPound,
    },
  };
}

function toIsoDate(milliseconds: number | undefined): string | null {
  return milliseconds ? new Date(milliseconds).toISOString() : null;
}
