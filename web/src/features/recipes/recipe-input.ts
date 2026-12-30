/** Rules for a recipe coming from a form. Used by the form itself and again on the server. */

import { z } from "zod";

import { productSizeSchema } from "@/features/inventory/product-input";
import { MAX_YIELD_PERCENT } from "@/domain/trim-yields";
import { RECIPE_KINDS } from "@/domain/types";
import { ALL_UNITS } from "@/domain/units";

const unitSchema = z.enum(ALL_UNITS);
const percentSchema = z
  .number()
  .positive("Enter a percent from 1 to 100.")
  .max(100, "Enter a percent from 1 to 100.");

export const targetPercentSchema = percentSchema.nullable();
export const menuPriceSchema = z.number().positive("Enter a price above zero.").nullable();

export const trimYieldSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("standard"), trimYieldId: z.string() }),
    z.object({
      type: z.literal("custom"),
      percent: z.number().positive().max(MAX_YIELD_PERCENT, "That yield is too high."),
    }),
  ])
  .nullable();

const recipeOnlyPricingSchema = productSizeSchema.extend({
  price: z.number().positive("Enter the price."),
  packQuantity: z.number().positive("Enter how much is in the case or pack."),
  packUnit: unitSchema,
  category: z.string(),
  supplierName: z.string().nullable(),
});

const ingredientItemSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("product"), productId: z.string() }),
  z.object({ type: z.literal("subRecipe"), recipeId: z.string() }),
  z.object({
    type: z.literal("recipeOnly"),
    name: z.string().trim().min(1),
    pricing: recipeOnlyPricingSchema,
  }),
  z.object({ type: z.literal("unpriced"), name: z.string().trim().min(1) }),
]);

export const recipeInputSchema = z.object({
  name: z.string().trim().min(1, "Not saved yet. Give the recipe a name."),
  kind: z.enum(RECIPE_KINDS),
  category: z.string().trim().min(1, "Pick a section."),
  batchQuantity: z.number().positive("Enter how much the recipe makes."),
  batchUnit: unitSchema,
  portions: z.number().positive("Enter how many plates this makes."),
  menuPrice: menuPriceSchema,
  targetFoodCostPercent: targetPercentSchema,
  steps: z.array(z.string().trim().min(1)),
  ingredients: z
    .array(
      z.object({
        item: ingredientItemSchema,
        quantity: z.number().positive("Enter an amount for each ingredient."),
        unit: unitSchema,
        trimYield: trimYieldSchema,
      }),
    )
    .min(1, "Add at least one ingredient."),
});

export type RecipeInput = z.infer<typeof recipeInputSchema>;
