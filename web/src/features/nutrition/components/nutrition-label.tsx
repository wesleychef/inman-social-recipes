import { ListCard } from "@/components/shared/lists";
import {
  formatNutrient,
  NUTRIENT_ROWS,
  type RecipeNutrition,
  servingFor,
} from "@/domain/nutrition";
import { isPlate } from "@/domain/recipes";
import type { Recipe } from "@/domain/types";
import { cn } from "@/lib/utils";

/** A nutrition table like the one on a package, per serving and for everything made. */
export function NutritionLabel({
  recipe,
  nutrition,
}: {
  recipe: Recipe;
  nutrition: RecipeNutrition;
}) {
  const { batchFraction, label } = servingFor(recipe);
  // For a recipe that makes one plate, both columns would say the same thing.
  const showsTotal = !isPlate(recipe) || recipe.portions !== 1;
  const layout = cn(
    "grid items-center gap-2.5 px-3.5 py-1.5",
    showsTotal ? "grid-cols-[minmax(0,1fr)_92px_92px]" : "grid-cols-[minmax(0,1fr)_92px]",
  );
  const incompleteMark = nutrition.notCounted.length > 0 ? " +" : "";

  return (
    <ListCard>
      <div className={cn(layout, "bg-muted text-xs font-semibold text-muted-foreground")}>
        <span>Nutrition</span>
        <span className="text-right">Per {label}</span>
        {showsTotal && (
          <span className="text-right">{isPlate(recipe) ? "All plates" : "Whole batch"}</span>
        )}
      </div>
      {NUTRIENT_ROWS.map(({ key, label: nutrient, unit, isPartOfRowAbove }) => (
        <div key={key} className={layout}>
          <span className={isPartOfRowAbove ? "pl-3.5 text-muted-foreground" : "font-semibold"}>
            {nutrient}
          </span>
          <span className="text-right tabular-nums">
            {formatNutrient(nutrition.totals[key] * batchFraction, unit)}
            {incompleteMark}
          </span>
          {showsTotal && (
            <span className="text-right tabular-nums">
              {formatNutrient(nutrition.totals[key], unit)}
              {incompleteMark}
            </span>
          )}
        </div>
      ))}
    </ListCard>
  );
}
