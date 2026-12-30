/** Rules for products and sizes coming from a form, checked in the form and on the server. */

import { z } from "zod";

import {
  CUP_WEIGHT_UNITS,
  EACH_SIZE_FORMATS,
  OFFER_APPROVALS,
  WEIGHT_SOURCES,
} from "@/domain/types";
import { ALL_UNITS } from "@/domain/units";

const weightSchema = z.number().positive("Use numbers above zero.").nullable();

export const productSizeSchema = z.object({
  gramsPerEach: weightSchema,
  gramsPerMl: weightSchema,
  eachWeightSource: z.enum(WEIGHT_SOURCES).nullable(),
  cupWeightSource: z.enum(WEIGHT_SOURCES).nullable(),
  eachSizeFormat: z.enum(EACH_SIZE_FORMATS).nullable(),
  cupWeightUnit: z.enum(CUP_WEIGHT_UNITS),
});

export const INCOMPLETE_OFFER_MESSAGE = "Each supplier needs a name, pack size and price.";

export const offerInputSchema = z.object({
  /** Null for an offer that hasn't been saved yet. */
  id: z.string().nullable(),
  supplierName: z.string().trim(),
  packQuantity: z.number(INCOMPLETE_OFFER_MESSAGE).positive(INCOMPLETE_OFFER_MESSAGE),
  packUnit: z.enum(ALL_UNITS),
  price: z.number(INCOMPLETE_OFFER_MESSAGE).min(0, INCOMPLETE_OFFER_MESSAGE),
  approval: z.enum(OFFER_APPROVALS),
});

export const productInputSchema = productSizeSchema.extend({
  name: z.string().trim().min(1, "Give the product a name."),
  category: z
    .string()
    .trim()
    .transform((category) => category || "Other"),
  stockUnit: z.enum(ALL_UNITS),
  isMadeInHouse: z.boolean(),
  offers: z.array(offerInputSchema),
});

export type OfferInput = z.infer<typeof offerInputSchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
