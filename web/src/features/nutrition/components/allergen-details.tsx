import type { ReactNode } from "react";

import { ListCard } from "@/components/shared/lists";
import { ALLERGEN_LABELS, type RecipeNutrition, summarizeAllergens } from "@/domain/nutrition";
import { joinNames } from "@/domain/text";
import type { Recipe } from "@/domain/types";

/** Every allergen in a recipe and exactly which ingredients it comes from. */
export function AllergenDetails({
  recipe,
  nutrition,
}: {
  recipe: Recipe;
  nutrition: RecipeNutrition;
}) {
  const summary = summarizeAllergens(recipe, nutrition);
  return (
    <ListCard>
      {summary.contains.map((allergen) => (
        <Detail key={allergen} title={ALLERGEN_LABELS[allergen]}>
          In {joinNames(nutrition.contains[allergen] ?? [])}
        </Detail>
      ))}
      {summary.checkLabelFor.map((allergen) => (
        <Detail
          key={allergen}
          title={`Check label for ${ALLERGEN_LABELS[allergen].toLowerCase()}`}
          isUncertain
        >
          On {joinNames(nutrition.checkLabelFor[allergen] ?? [])}
        </Detail>
      ))}
      {summary.readLabel.length > 0 && (
        <Detail title="Read the label" isUncertain>
          Blend or sauce: {joinNames(summary.readLabel)}
        </Detail>
      )}
      {summary.unknown.length > 0 && (
        <Detail title="Allergens not known" isUncertain>
          {joinNames(summary.unknown)}
        </Detail>
      )}
      {!summary.hasIngredients && (
        <Detail title="Allergens not known" isUncertain>
          No ingredients entered yet
        </Detail>
      )}
      {summary.isClear && (
        <Detail title="None of the 9 common allergens">Based on the ingredients listed</Detail>
      )}
    </ListCard>
  );
}

function Detail({
  title,
  isUncertain = false,
  children,
}: {
  title: string;
  isUncertain?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="px-3.5 py-2">
      <strong className={isUncertain ? "font-semibold text-destructive" : "font-semibold"}>
        {title}
      </strong>
      <p className="text-xs text-muted-foreground">{children}</p>
    </div>
  );
}
