/** Reads the JSON files in `database/reference-data`. Used by the seed and import scripts. */

import { readFile } from "node:fs/promises";
import path from "node:path";

import type { NutritionFacts, Product, ProductSize } from "@/domain/types";
import type { YieldFoodFile } from "@/server/repositories/reference-data";

const REFERENCE_FOLDER = path.join(process.cwd(), "database", "reference-data");

async function readJson<T>(fileName: string): Promise<T> {
  return JSON.parse(await readFile(path.join(REFERENCE_FOLDER, fileName), "utf8")) as T;
}

export function readYieldFoods(): Promise<YieldFoodFile[]> {
  return readJson("trim-yields.json");
}

export function readNutritionFacts(): Promise<NutritionFacts[]> {
  return readJson("nutrition.json");
}

type KnownSize = Pick<
  ProductSize,
  "gramsPerEach" | "gramsPerMl" | "eachWeightSource" | "cupWeightSource"
>;

export async function readProductSizes(): Promise<Map<string, KnownSize>> {
  const rows = await readJson<(KnownSize & { productId: string })[]>("product-sizes.json");
  return new Map(rows.map(({ productId, ...size }) => [productId, size]));
}

/**
 * Fills in what the reference file knows about a product's size. Weights the product already
 * has are kept, and nothing changes once someone has set a size themselves.
 */
export function withKnownSize(product: Product, knownSizes: Map<string, KnownSize>): Product {
  const isAlreadySet = product.eachWeightSource !== null || product.cupWeightSource !== null;
  const known = knownSizes.get(product.id);
  if (isAlreadySet || !known) return product;

  const gramsPerEach = product.gramsPerEach ?? known.gramsPerEach;
  const gramsPerMl = product.gramsPerMl ?? known.gramsPerMl;
  return {
    ...product,
    gramsPerEach,
    gramsPerMl,
    eachWeightSource: gramsPerEach ? known.eachWeightSource : null,
    cupWeightSource: gramsPerMl ? known.cupWeightSource : null,
  };
}
