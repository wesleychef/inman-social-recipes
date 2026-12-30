/** The small print under an ingredient: where the price comes from, or what is missing. */

import { formatAmount, formatMoney } from "@/domain/format";
import { supplierLabel } from "@/domain/products";
import type { IngredientCost } from "@/domain/recipe-costing";
import { unitLabel } from "@/domain/units";

export interface IngredientNote {
  text: string;
  /** Shown in red: this line's cost is missing or incomplete. */
  isProblem: boolean;
}

export function managerNote(cost: IngredientCost): IngredientNote {
  switch (cost.type) {
    case "free":
      return { text: "", isProblem: false };
    case "subRecipe":
      return subRecipeNote(cost);
    case "product":
      return productNote(cost);
  }
}

function subRecipeNote(cost: Extract<IngredientCost, { type: "subRecipe" }>): IngredientNote {
  const { subRecipe } = cost;
  if (!subRecipe) return { text: "Pick a sub recipe in Edit", isProblem: true };
  if (cost.cost === null) {
    const unit = unitLabel(subRecipe.batchUnit);
    return { text: `Measure it like its yield, in ${unit}`, isProblem: true };
  }
  if (cost.missingPriceCount > 0) return { text: "Some prices missing", isProblem: true };
  return { text: batchNote(cost), isProblem: false };
}

function batchNote({ subRecipe }: Extract<IngredientCost, { type: "subRecipe" }>): string {
  if (!subRecipe) return "";
  const batch = formatAmount(subRecipe.batchQuantity, subRecipe.batchUnit);
  return `Sub recipe, from a ${batch} batch`;
}

function productNote(cost: Extract<IngredientCost, { type: "product" }>): IngredientNote {
  const { product, trimYield, purchaseQuantity, offer, isRecipeOnly } = cost;
  if (!product) return { text: "Pick a product in Edit", isProblem: true };

  const notes: string[] = [];
  if (trimYield && purchaseQuantity !== null) {
    const amount = formatAmount(purchaseQuantity, product.stockUnit);
    notes.push(`${trimYield.name}, start with ${amount}`);
  }
  if (purchaseQuantity === null) notes.push("Needs a size. Set it under Inventory, Sizes");
  else if (!offer) notes.push("No price yet");

  const isProblem = cost.cost === null;
  if (notes.length > 0 || !offer) return { text: notes.join(" · "), isProblem };
  if (isRecipeOnly) return { text: "This recipe only", isProblem };

  const unitPrice = `${formatMoney(offer.pricePerStockUnit)} / ${unitLabel(product.stockUnit)}`;
  return { text: `${supplierLabel(offer)}, ${unitPrice}`, isProblem };
}

/** Cooks see how much to start with, but nothing about suppliers or prices. */
export function cookNote(cost: IngredientCost): string {
  if (cost.type === "subRecipe") return batchNote(cost);
  if (cost.type !== "product") return "";
  const { product, trimYield, purchaseQuantity } = cost;
  if (!product || !trimYield || purchaseQuantity === null) return "";
  return `${trimYield.name}, start with ${formatAmount(purchaseQuantity, product.stockUnit)}`;
}
