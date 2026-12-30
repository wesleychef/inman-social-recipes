import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { ListCard, Note } from "@/components/shared/lists";
import { formatPartialMoney, formatPercent } from "@/domain/format";
import { isPlate } from "@/domain/recipes";
import { unitLabel } from "@/domain/units";
import { AllergenSummaryText } from "@/features/nutrition/components/allergen-summary";
import { cn } from "@/lib/utils";

import { recipeHref } from "../links";
import type { RecipeListItem } from "../recipe-list-item";

const ROW_LAYOUT = "grid grid-cols-[minmax(0,1fr)_84px_64px] items-center gap-2.5 px-3.5";

interface RecipeTableProps {
  recipes: RecipeListItem[];
  emptyMessage: string;
}

/** Recipes with their cost, food cost and allergens. */
export function RecipeTable({ recipes, emptyMessage }: RecipeTableProps) {
  if (recipes.length === 0) return <Note>{emptyMessage}</Note>;
  const showsCosts = recipes.some((recipe) => recipe.cost !== null);
  return (
    <ListCard>
      {showsCosts && (
        <div className={cn(ROW_LAYOUT, "py-1.5 text-xs font-semibold text-muted-foreground")}>
          <span>Recipe</span>
          <span className="text-right">Cost</span>
          <span className="text-right">Food %</span>
        </div>
      )}
      {recipes.map((recipe) => (
        <RecipeRow key={recipe.id} recipe={recipe} />
      ))}
    </ListCard>
  );
}

function RecipeRow({ recipe }: { recipe: RecipeListItem }) {
  const { cost } = recipe;
  const details = [
    isPlate(recipe) ? null : "Sub recipe",
    recipe.category,
    recipe.isSample ? "sample" : null,
  ].filter(Boolean);

  return (
    <Link href={recipeHref(recipe.id)} className={cn(ROW_LAYOUT, "py-2 hover:bg-muted")}>
      <span>
        <strong className="block font-semibold">{recipe.name}</strong>
        <span className="text-xs text-muted-foreground">{details.join(", ")}</span>
      </span>
      {cost ? (
        <>
          <span className="text-right tabular-nums">
            <strong className="block font-semibold">
              {formatPartialMoney(cost.total, cost.missingPriceCount)}
            </strong>
            <span className="text-xs text-muted-foreground">
              per {isPlate(recipe) ? "plate" : unitLabel(recipe.batchUnit)}
            </span>
          </span>
          <span className="text-right tabular-nums">
            {cost.foodCostPercent !== null && formatPercent(cost.foodCostPercent)}
          </span>
        </>
      ) : (
        <ChevronRight className="col-start-3 size-4 justify-self-end text-link" aria-hidden />
      )}
      <AllergenSummaryText summary={recipe.allergens} className="col-span-full" />
    </Link>
  );
}
