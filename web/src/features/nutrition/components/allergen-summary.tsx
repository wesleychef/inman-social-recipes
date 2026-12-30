import { ALLERGEN_LABELS, type AllergenSummary } from "@/domain/nutrition";
import { joinNames } from "@/domain/text";
import type { Allergen } from "@/domain/types";
import { cn } from "@/lib/utils";

function allergenNames(allergens: Allergen[]): string {
  return joinNames(allergens.map((allergen) => ALLERGEN_LABELS[allergen]));
}

/**
 * The short allergen text shown with every recipe. Anything uncertain is in red, so "none"
 * only ever means that every ingredient was known and clear.
 */
export function AllergenSummaryText({
  summary,
  className,
}: {
  summary: AllergenSummary;
  className?: string;
}) {
  const { contains, checkLabelFor, readLabel, unknown, hasIngredients, isClear } = summary;
  const needsLabelCheck = checkLabelFor.length > 0 || readLabel.length > 0;

  return (
    <span className={cn("block text-xs leading-snug", className)}>
      {!hasIngredients && (
        <span className="text-destructive">No ingredients yet, so allergens aren’t known</span>
      )}
      {isClear && "None of the 9 common allergens"}
      {contains.length > 0 && (
        <span className="block">
          <strong className="font-semibold">Contains</strong> {allergenNames(contains)}
        </span>
      )}
      {needsLabelCheck && (
        <span className="block text-destructive">
          {checkLabelFor.length > 0
            ? `Check label for ${allergenNames(checkLabelFor).toLowerCase()}`
            : `Check label: ${joinNames(readLabel)}`}
        </span>
      )}
      {unknown.length > 0 && (
        <span className="block text-destructive">Allergens not known: {joinNames(unknown)}</span>
      )}
    </span>
  );
}
