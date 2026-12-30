/** Trim yields: finding the right one for a product and applying it to a price. */

import { roundTo } from "./numbers";
import { findCostingOffer } from "./products";
import { toWords } from "./text";
import type { Product, TrimYield, TrimYieldChoice, YieldFood, YieldSource } from "./types";

export const YIELD_SOURCE_LABELS: Record<YieldSource, string> = {
  usda_food_buying_guide: "USDA Food Buying Guide",
  usda_food_database: "USDA food database",
  alaska_sea_grant: "Alaska Sea Grant",
  cutting_example: "Cutting example",
  fish_yield_chart: "Fish yield chart",
};

const CUSTOM_YIELD_NAME = "Your yield";
/** Over 100 is allowed: dried pasta and rice weigh more once cooked. */
export const MAX_YIELD_PERCENT = 300;
const MAX_SEARCH_RESULTS = 40;

/** Categories with something to trim. */
const TRIMMED_CATEGORIES = ["Produce", "Meat", "Seafood"];
const CATEGORIES_WITH_YIELDS = [...TRIMMED_CATEGORIES, "Dairy"];

export interface ResolvedYield {
  name: string;
  percent: number;
}

/** Looks up a choice. Null means the ingredient is used as purchased. */
export function resolveTrimYield(
  trimYields: Record<string, TrimYield>,
  choice: TrimYieldChoice | null,
): ResolvedYield | null {
  if (!choice) return null;
  if (choice.type === "custom") return { name: CUSTOM_YIELD_NAME, percent: choice.percent };
  return trimYields[choice.trimYieldId] ?? null;
}

export function isValidYieldPercent(percent: number | null): percent is number {
  return percent !== null && percent > 0 && percent <= MAX_YIELD_PERCENT;
}

/** A typed 100% is the same as no trimming, so it is stored as no choice. */
export function customYieldChoice(percent: number): TrimYieldChoice | null {
  return percent === 100 ? null : { type: "custom", percent };
}

type NamedProduct = Pick<Product, "name" | "searchAliases" | "category">;

/** Yields for a product, from the food whose keywords match its name most specifically. */
export function findYieldsForProduct(product: NamedProduct, yieldFoods: YieldFood[]): TrimYield[] {
  if (!CATEGORIES_WITH_YIELDS.includes(product.category)) return [];
  const productWords = new Set(toWords(`${product.name} ${product.searchAliases ?? ""}`));

  let mostWordsMatched = 0;
  let matchingFoods: YieldFood[] = [];
  for (const food of yieldFoods) {
    for (const keyword of food.keywords) {
      // "Filet" alone means beef tenderloin only on meat, never on fish or produce.
      const isAmbiguousFilet =
        keyword.length === 1 && keyword[0] === "filet" && product.category !== "Meat";
      if (isAmbiguousFilet || !keyword.every((word) => productWords.has(word))) continue;

      if (keyword.length > mostWordsMatched) {
        mostWordsMatched = keyword.length;
        matchingFoods = [];
      }
      if (keyword.length === mostWordsMatched && !matchingFoods.includes(food)) {
        matchingFoods.push(food);
      }
    }
  }
  return matchingFoods.flatMap((food) => food.yields);
}

/** Whether the app should ask about trimming when this product is added to a recipe. */
export function shouldAskForYield(product: NamedProduct, yieldFoods: YieldFood[]): boolean {
  return (
    TRIMMED_CATEGORIES.includes(product.category) ||
    findYieldsForProduct(product, yieldFoods).length > 0
  );
}

/** Searches every yield, with the ones that suit the product first. */
export function searchYields(
  search: string,
  suggested: TrimYield[],
  yieldFoods: YieldFood[],
): TrimYield[] {
  const terms = toWords(search);
  if (terms.length === 0) return suggested;

  const matches = (trimYield: TrimYield) => {
    const text = toWords(`${trimYield.foodName} ${trimYield.name}`).join(" ");
    return terms.every((term) => text.includes(term));
  };
  const startsWithTerm = (trimYield: TrimYield) =>
    toWords(trimYield.foodName).join(" ").startsWith(terms[0]) ? 1 : 0;

  const suggestedMatches = suggested.filter(matches);
  const otherMatches = yieldFoods
    .flatMap((food) => food.yields)
    .filter((trimYield) => !suggestedMatches.includes(trimYield) && matches(trimYield))
    .sort((a, b) => startsWithTerm(b) - startsWithTerm(a));

  return [...suggestedMatches, ...otherMatches].slice(0, MAX_SEARCH_RESULTS);
}

/** What a usable unit really costs once the trim is thrown away. */
export function priceAfterTrim(
  product: Parameters<typeof findCostingOffer>[0],
  percent: number,
): number | null {
  const offer = findCostingOffer(product);
  return offer ? offer.pricePerStockUnit / (percent / 100) : null;
}

export function yieldPercentLabel(resolvedYield: ResolvedYield | null): string {
  return `${resolvedYield ? roundTo(resolvedYield.percent, 2) : 100}% yield`;
}
