import { ListCard } from "@/components/shared/lists";
import { formatAmount } from "@/domain/format";
import { calculateNutrition, findNutritionFacts, formatNutrient } from "@/domain/nutrition";
import { ingredientName } from "@/domain/recipes";
import type { Kitchen, Recipe, RecipeIngredient } from "@/domain/types";

/** Calories by ingredient, and where each figure comes from. */
export function IngredientNutritionList({ kitchen, recipe }: { kitchen: Kitchen; recipe: Recipe }) {
  return (
    <ListCard>
      {recipe.ingredients.map((ingredient, index) => (
        <div key={index} className="px-3.5 py-2">
          <div className="flex justify-between gap-3">
            <strong className="font-semibold">{ingredientName(kitchen, ingredient)}</strong>
            <span className="tabular-nums">{caloriesText(kitchen, ingredient)}</span>
          </div>
          <p className="text-xs text-muted-foreground">{sourceText(kitchen, ingredient)}</p>
        </div>
      ))}
    </ListCard>
  );
}

function caloriesText(kitchen: Kitchen, ingredient: RecipeIngredient): string {
  const { totals, notCounted } = calculateNutrition(kitchen, { ingredients: [ingredient] });
  const isIncomplete = notCounted.length > 0;
  if (isIncomplete && totals.calories === 0) return "–";
  return `${formatNutrient(totals.calories, "")}${isIncomplete ? " +" : ""} cal`;
}

function sourceText(kitchen: Kitchen, ingredient: RecipeIngredient): string {
  const { item, quantity, unit } = ingredient;
  const amount = formatAmount(quantity, unit);
  const facts = item.type === "product" ? findNutritionFacts(kitchen, item.productId) : null;
  if (!facts) return amount;
  if (!facts.per100Grams) return `${amount}. No figures yet`;

  const { notCounted } = calculateNutrition(kitchen, { ingredients: [ingredient] });
  const closeMatch = facts.isCloseMatch ? "Close match, not exact: " : "";
  const missingWeight =
    notCounted.length > 0 ? ". Needs a weight, set it under Inventory, Sizes" : "";
  return `${amount}. ${closeMatch}${facts.source ?? ""}${missingWeight}`;
}
