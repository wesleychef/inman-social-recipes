/**
 * The Postgres tables. Column names are written in camelCase here and become snake_case in
 * the database (see `casing` in client.ts and drizzle.config.ts).
 *
 * After changing this file, run `npm run db:generate` to create a migration.
 */

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { COUNT_STATUSES } from "@/domain/inventory-counts";
import { DEFAULT_PRICE_ALERT_LIMITS } from "@/domain/price-alerts";
import {
  ALLERGENS,
  CUP_WEIGHT_UNITS,
  EACH_SIZE_FORMATS,
  LABEL_REVIEWS,
  type NutrientAmounts,
  OFFER_APPROVALS,
  type Recipe,
  RECIPE_KINDS,
  type RecipeOnlyPricing,
  WEIGHT_SOURCES,
  YIELD_SOURCES,
} from "@/domain/types";
import { ALL_UNITS } from "@/domain/units";

import type { KitchenSnapshot } from "../repositories/kitchen-snapshot";

// ---------------------------------------------------------------------------
// Column types used more than once
// ---------------------------------------------------------------------------

/** A timestamp read and written as an ISO string, so rows can go to the browser as they are. */
const isoTimestamp = customType<{ data: string; driverData: string }>({
  dataType: () => "timestamp with time zone",
  fromDriver: (value) => new Date(value).toISOString(),
});

/** Dollars. Four decimals, because some items cost less than a cent per ounce. */
const money = () => numeric({ precision: 12, scale: 4, mode: "number" });
const createdAt = () =>
  isoTimestamp()
    .notNull()
    .default(sql`now()`);

export const unitEnum = pgEnum("unit", ALL_UNITS);
export const recipeKindEnum = pgEnum("recipe_kind", RECIPE_KINDS);
export const offerApprovalEnum = pgEnum("offer_approval", OFFER_APPROVALS);
export const weightSourceEnum = pgEnum("weight_source", WEIGHT_SOURCES);
export const eachSizeFormatEnum = pgEnum("each_size_format", EACH_SIZE_FORMATS);
export const cupWeightUnitEnum = pgEnum("cup_weight_unit", CUP_WEIGHT_UNITS);
export const allergenEnum = pgEnum("allergen", ALLERGENS);
export const labelReviewEnum = pgEnum("label_review", LABEL_REVIEWS);
export const yieldSourceEnum = pgEnum("yield_source", YIELD_SOURCES);
export const countStatusEnum = pgEnum("count_status", COUNT_STATUSES);

// ---------------------------------------------------------------------------
// Products and suppliers
// ---------------------------------------------------------------------------

export const suppliers = pgTable("suppliers", {
  id: text().primaryKey(),
  name: text().notNull().unique(),
  isTrusted: boolean().notNull().default(false),
});

export const products = pgTable("products", {
  id: text().primaryKey(),
  name: text().notNull(),
  category: text().notNull(),
  stockUnit: unitEnum().notNull(),
  searchAliases: text(),
  quantityOnHand: doublePrecision().notNull().default(0),
  isMadeInHouse: boolean().notNull().default(false),
  /** Taken off the list but kept, so it can come back with its prices. */
  isArchived: boolean().notNull().default(false),
  isSample: boolean().notNull().default(false),
  gramsPerEach: doublePrecision(),
  gramsPerMl: doublePrecision(),
  eachWeightSource: weightSourceEnum(),
  cupWeightSource: weightSourceEnum(),
  eachSizeFormat: eachSizeFormatEnum(),
  cupWeightUnit: cupWeightUnitEnum().notNull().default("oz"),
});

export const supplierOffers = pgTable(
  "supplier_offers",
  {
    id: text().primaryKey(),
    productId: text()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Null when the price was entered without naming a supplier. */
    supplierId: text().references(() => suppliers.id),
    sku: text(),
    packQuantity: doublePrecision().notNull(),
    packUnit: unitEnum().notNull(),
    price: money().notNull(),
    previousPrice: money(),
    acknowledgedPrice: money(),
    approval: offerApprovalEnum().notNull().default("default"),
    priceUpdatedAt: isoTimestamp(),
  },
  (table) => [
    index().on(table.productId),
    check("offer_pack_quantity_is_positive", sql`${table.packQuantity} > 0`),
    check("offer_price_is_not_negative", sql`${table.price} >= 0`),
  ],
);

// ---------------------------------------------------------------------------
// Reference data, loaded by `npm run db:seed`
// ---------------------------------------------------------------------------

export const yieldFoods = pgTable("yield_foods", {
  name: text().primaryKey(),
  /** Phrases that identify the food in a product name, such as "beef tenderloin". */
  keywords: text().array().notNull(),
  sortOrder: integer().notNull(),
});

export const trimYields = pgTable("trim_yields", {
  id: text().primaryKey(),
  foodName: text()
    .notNull()
    .references(() => yieldFoods.name),
  name: text().notNull(),
  percent: doublePrecision().notNull(),
  source: yieldSourceEnum().notNull(),
  sortOrder: integer().notNull(),
});

/**
 * `productId` is deliberately not a foreign key. These figures took research, so they have
 * to survive a product being deleted and added back.
 */
export const nutritionFacts = pgTable("nutrition_facts", {
  productId: text().primaryKey(),
  productName: text().notNull(),
  contains: allergenEnum().array().notNull(),
  checkLabelFor: allergenEnum().array().notNull(),
  isBlend: boolean().notNull(),
  labelReview: labelReviewEnum().notNull(),
  source: text(),
  isCloseMatch: boolean().notNull(),
  per100Grams: jsonb().$type<NutrientAmounts>(),
});

// ---------------------------------------------------------------------------
// Recipes
// ---------------------------------------------------------------------------

export const recipes = pgTable(
  "recipes",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    kind: recipeKindEnum().notNull(),
    category: text().notNull(),
    batchQuantity: doublePrecision().notNull(),
    batchUnit: unitEnum().notNull(),
    portions: doublePrecision().notNull().default(1),
    menuPrice: money(),
    targetFoodCostPercent: doublePrecision(),
    isOnMenu: boolean().notNull().default(true),
    steps: text().array().notNull(),
    isSample: boolean().notNull().default(false),
  },
  (table) => [check("recipe_batch_is_positive", sql`${table.batchQuantity} > 0`)],
);

/** Exactly one of `productId`, `subRecipeId` and `customName` says what the line is. */
export const recipeIngredients = pgTable(
  "recipe_ingredients",
  {
    recipeId: text()
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    /** Order within the recipe, starting at 0. */
    position: integer().notNull(),
    productId: text().references(() => products.id),
    subRecipeId: text().references(() => recipes.id),
    customName: text(),
    /** A price for this recipe only. Goes with `customName`. */
    recipeOnlyPricing: jsonb().$type<RecipeOnlyPricing>(),
    quantity: doublePrecision().notNull(),
    unit: unitEnum().notNull(),
    trimYieldId: text().references(() => trimYields.id),
    customYieldPercent: doublePrecision(),
  },
  (table) => [
    primaryKey({ columns: [table.recipeId, table.position] }),
    index().on(table.productId),
    index().on(table.subRecipeId),
    check(
      "ingredient_is_one_kind",
      sql`num_nonnulls(${table.productId}, ${table.subRecipeId}, ${table.customName}) = 1`,
    ),
    check(
      "ingredient_has_one_yield",
      sql`num_nonnulls(${table.trimYieldId}, ${table.customYieldPercent}) <= 1`,
    ),
  ],
);

export const recipeHistoryReasonEnum = pgEnum("recipe_history_reason", ["changed", "deleted"]);

/** Copies of recipes as they were before a change or a deletion. */
export const recipeHistory = pgTable(
  "recipe_history",
  {
    id: text().primaryKey(),
    /** Not a foreign key: the recipe may be gone, which is the point. */
    recipeId: text().notNull(),
    reason: recipeHistoryReasonEnum().notNull(),
    recipe: jsonb().$type<Recipe>().notNull(),
    /** From a one-tap change, such as a new price. Several in a row share one copy. */
    isQuickEdit: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.recipeId, table.createdAt)],
);

// ---------------------------------------------------------------------------
// Inventory counts and ordering
// ---------------------------------------------------------------------------

export const inventoryCounts = pgTable(
  "inventory_counts",
  {
    id: text().primaryKey(),
    date: date({ mode: "string" }).notNull(),
    status: countStatusEnum().notNull(),
    note: text(),
    openedAt: createdAt(),
    closedAt: isoTimestamp(),
    canceledAt: isoTimestamp(),
  },
  (table) => [
    uniqueIndex("only_one_open_count")
      .on(table.status)
      .where(sql`${table.status} = 'open'`),
    uniqueIndex("one_count_per_date")
      .on(table.date)
      .where(sql`${table.status} <> 'canceled'`),
  ],
);

/** Names and prices are copied in, so old counts never change when a product does. */
export const inventoryCountLines = pgTable(
  "inventory_count_lines",
  {
    countId: text()
      .notNull()
      .references(() => inventoryCounts.id, { onDelete: "cascade" }),
    /** Not a foreign key: a past count outlives the products in it. */
    productId: text().notNull(),
    productName: text().notNull(),
    category: text().notNull(),
    unit: unitEnum().notNull(),
    supplierName: text().notNull(),
    quantity: doublePrecision(),
    unitPrice: numeric({ precision: 14, scale: 6, mode: "number" }),
  },
  (table) => [primaryKey({ columns: [table.countId, table.productId] })],
);

/** What is on the next order. Products that aren't being ordered have no row. */
export const orderLines = pgTable(
  "order_lines",
  {
    productId: text()
      .primaryKey()
      .references(() => products.id, { onDelete: "cascade" }),
    packs: integer().notNull(),
  },
  (table) => [check("order_packs_is_positive", sql`${table.packs} > 0`)],
);

// ---------------------------------------------------------------------------
// Settings and restore points
// ---------------------------------------------------------------------------

export const SETTINGS_ROW_ID = 1;

/** A single row, enforced by the check, because there is one kitchen. */
export const kitchenSettings = pgTable(
  "kitchen_settings",
  {
    id: integer().primaryKey().default(SETTINGS_ROW_ID),
    targetFoodCostPercent: doublePrecision(),
    alertChangePercent: doublePrecision()
      .notNull()
      .default(DEFAULT_PRICE_ALERT_LIMITS.changePercent),
    alertExpensiveChangePercent: doublePrecision()
      .notNull()
      .default(DEFAULT_PRICE_ALERT_LIMITS.expensiveChangePercent),
    alertExpensivePackPrice: money()
      .notNull()
      .default(DEFAULT_PRICE_ALERT_LIMITS.expensivePackPrice),
    alertExpensivePricePerPound: money()
      .notNull()
      .default(DEFAULT_PRICE_ALERT_LIMITS.expensivePricePerPound),
  },
  (table) => [check("settings_has_one_row", sql`${table.id} = 1`)],
);

export const restorePointReasonEnum = pgEnum("restore_point_reason", [
  "daily",
  "manual",
  "before_restore",
]);

/** A full copy of the kitchen's own data, to go back to if something goes wrong. */
export const restorePoints = pgTable(
  "restore_points",
  {
    id: text().primaryKey(),
    reason: restorePointReasonEnum().notNull(),
    kitchenDate: date({ mode: "string" }).notNull(),
    createdAt: createdAt(),
    recipeCount: integer().notNull(),
    productCount: integer().notNull(),
    snapshot: jsonb().$type<KitchenSnapshot>().notNull(),
  },
  (table) => [
    uniqueIndex("one_daily_restore_point")
      .on(table.kitchenDate)
      .where(sql`${table.reason} = 'daily'`),
  ],
);
