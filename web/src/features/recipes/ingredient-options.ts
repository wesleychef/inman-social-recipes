/** The list under the ingredient box: what the typed text could mean, best match first. */

import { formatMoney, formatNumber, formatPartialMoney } from "@/domain/format";
import {
  findExactIngredient,
  type IngredientMatch,
  searchIngredients,
  searchTrimmedProducts,
} from "@/domain/ingredient-search";
import { findCostingOffer, supplierLabel } from "@/domain/products";
import { costPerServing } from "@/domain/recipe-costing";
import { priceAfterTrim } from "@/domain/trim-yields";
import type { Kitchen, Product, TrimYieldChoice } from "@/domain/types";
import { unitLabel } from "@/domain/units";

type LinkedItem = IngredientMatch["item"];

/** What someone chose from the list. */
export type IngredientChoice =
  | { type: "match"; item: LinkedItem; trimYield: TrimYieldChoice | null }
  | { type: "unpriced"; name: string }
  | { type: "newProduct"; name: string }
  | { type: "newSubRecipe"; name: string };

export interface IngredientOption {
  /** Unique within the list. */
  id: string;
  title: string;
  detail: string;
  aside?: string;
  choice: IngredientChoice;
  /**
   * What to ask before Enter links this, or null when what was typed leaves no doubt.
   * Basil is not basil oil, and a wrong guess gives wrong costs and wrong allergens.
   */
  question: string | null;
}

/** `recipeId` is the recipe being edited, which can't be its own ingredient. */
export function listIngredientOptions(
  kitchen: Kitchen,
  name: string,
  recipeId: string | null,
): IngredientOption[] {
  const matches = searchIngredients(kitchen, name, recipeId);
  const hasSubRecipe = matches.some(({ item }) => item.type === "subRecipe");

  return [
    ...listCuts(kitchen, name),
    ...listMatches(kitchen, name, recipeId, matches),
    {
      id: "new product",
      title: `+ Add “${name}” as a new ingredient`,
      detail: "Set its price per pound, each, volume or case",
      choice: { type: "newProduct", name },
      question: null,
    },
    {
      id: "unpriced",
      title: `Use “${name}” without a price`,
      detail: "For things like water",
      choice: { type: "unpriced", name },
      question: null,
    },
    ...(hasSubRecipe
      ? []
      : [
          {
            id: "new sub recipe",
            title: `+ Make “${name}” a new sub recipe`,
            detail: "Build it now, then come back here",
            choice: { type: "newSubRecipe", name } as const,
            question: null,
          },
        ]),
  ];
}

/** A product together with a cut, like tenderloin as a cleaned filet. Always worth asking. */
function listCuts(kitchen: Kitchen, name: string): IngredientOption[] {
  return searchTrimmedProducts(kitchen, name).map(({ product, trimYield }) => ({
    id: `${product.id} ${trimYield.id}`,
    title: trimYield.name,
    detail: `${product.name}, ${trimmedPriceText(product, trimYield.percent)}`,
    aside: `${formatNumber(trimYield.percent)}%`,
    choice: {
      type: "match",
      item: { type: "product", productId: product.id },
      trimYield: { type: "standard", trimYieldId: trimYield.id },
    },
    question: didYouMean(`${trimYield.name}, ${product.name}`),
  }));
}

function listMatches(
  kitchen: Kitchen,
  name: string,
  recipeId: string | null,
  matches: IngredientMatch[],
): IngredientOption[] {
  const exact = findExactIngredient(kitchen, name, recipeId);
  const exactId = exact && itemId(exact.item);
  return matches.map(({ item, name: matchName }) => ({
    id: itemId(item),
    title: matchName,
    detail: ingredientPriceText(kitchen, item),
    choice: { type: "match", item, trimYield: null },
    question: itemId(item) === exactId ? null : didYouMean(matchName),
  }));
}

function itemId(item: LinkedItem): string {
  return item.type === "product" ? item.productId : item.recipeId;
}

function didYouMean(name: string): string {
  return `Did you mean “${name}”?`;
}

/** "Harbor Foodservice, $3.96 / lb" or "Sub recipe, $2.73 / qt" */
export function ingredientPriceText(kitchen: Kitchen, item: LinkedItem): string {
  if (item.type === "subRecipe") {
    const recipe = kitchen.recipes[item.recipeId];
    if (!recipe) return "";
    const { total, missingPriceCount } = costPerServing(kitchen, recipe);
    const price = formatPartialMoney(total, missingPriceCount);
    return `Sub recipe, ${price} / ${unitLabel(recipe.batchUnit)}`;
  }
  const product = kitchen.products[item.productId];
  const offer = product && findCostingOffer(product);
  if (!offer) return "No price yet";
  const price = formatMoney(offer.pricePerStockUnit);
  return `${supplierLabel(offer)}, ${price} / ${unitLabel(product.stockUnit)}`;
}

function trimmedPriceText(product: Product, percent: number): string {
  const price = priceAfterTrim(product, percent);
  if (price === null) return "no price yet";
  return `${formatMoney(price)} / ${unitLabel(product.stockUnit)} after trim`;
}
