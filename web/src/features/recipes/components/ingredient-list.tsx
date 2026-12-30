"use client";

import Link from "next/link";
import { useState } from "react";

import { ListCard } from "@/components/shared/lists";
import { NumberInput } from "@/components/shared/number-input";
import { Button } from "@/components/ui/button";
import { formatPartialMoney, formatMoney } from "@/domain/format";
import { costIngredient } from "@/domain/recipe-costing";
import { ingredientName } from "@/domain/recipes";
import { resolveTrimYield, shouldAskForYield, yieldPercentLabel } from "@/domain/trim-yields";
import type { Kitchen, Recipe, RecipeIngredient } from "@/domain/types";
import { type Amount, convertQuantity, toReadableAmount, unitLabel } from "@/domain/units";
import { cn } from "@/lib/utils";

import { cookNote, managerNote } from "../ingredient-note";
import { editRecipeHref, recipeHref } from "../links";

interface IngredientListProps {
  kitchen: Kitchen;
  recipe: Recipe;
  scale: number;
  isCookView: boolean;
  onScaleChange: (scale: number | null) => void;
  onEditYield: (ingredientIndex: number) => void;
}

/** The recipe's ingredients. Typing over any amount scales the whole recipe to match. */
export function IngredientList({ recipe, ...props }: IngredientListProps) {
  return (
    <ListCard>
      {recipe.ingredients.map((ingredient, index) => (
        <IngredientLine
          key={index}
          {...props}
          recipe={recipe}
          ingredient={ingredient}
          index={index}
        />
      ))}
    </ListCard>
  );
}

interface IngredientLineProps extends IngredientListProps {
  ingredient: RecipeIngredient;
  index: number;
}

function IngredientLine({
  kitchen,
  recipe,
  ingredient,
  index,
  scale,
  isCookView,
  onScaleChange,
  onEditYield,
}: IngredientLineProps) {
  const cost = costIngredient(kitchen, ingredient, scale);
  const note = isCookView ? { text: cookNote(cost), isProblem: false } : managerNote(cost);

  return (
    <div
      className={cn(
        "grid items-center gap-2.5 px-3.5 py-2",
        isCookView ? "grid-cols-[112px_minmax(0,1fr)]" : "grid-cols-[112px_minmax(0,1fr)_70px]",
      )}
    >
      <IngredientAmount
        name={ingredientName(kitchen, ingredient)}
        ingredient={ingredient}
        scale={scale}
        onScaleChange={onScaleChange}
      />
      <div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <IngredientTitle
            kitchen={kitchen}
            recipe={recipe}
            ingredient={ingredient}
            index={index}
            batches={cost.type === "subRecipe" ? cost.batches : null}
            isCookView={isCookView}
          />
          {!isCookView && (
            <YieldButton
              kitchen={kitchen}
              ingredient={ingredient}
              onClick={() => onEditYield(index)}
            />
          )}
        </div>
        {note.text && (
          <span
            className={cn("text-xs", note.isProblem ? "text-destructive" : "text-muted-foreground")}
          >
            {note.text}
          </span>
        )}
      </div>
      {!isCookView && cost.type !== "free" && (
        <span className="text-right tabular-nums">
          {cost.cost === null
            ? formatMoney(null)
            : formatPartialMoney(cost.cost, cost.missingPriceCount)}
        </span>
      )}
    </div>
  );
}

/** Shows the scaled amount in the unit a cook would reach for. */
function IngredientAmount({
  name,
  ingredient,
  scale,
  onScaleChange,
}: {
  name: string;
  ingredient: RecipeIngredient;
  scale: number;
  onScaleChange: (scale: number | null) => void;
}) {
  // While typing, the unit has to stay put. Otherwise "16 oz" would turn into pounds halfway.
  const [amountWhileEditing, setAmountWhileEditing] = useState<Amount | null>(null);
  const scaledAmount =
    scale === 1 ? ingredient : toReadableAmount(ingredient.quantity * scale, ingredient.unit);
  const { quantity, unit } = amountWhileEditing ?? scaledAmount;

  const scaleToAmount = (typed: number) => {
    const inRecipeUnit = convertQuantity(typed, unit, ingredient.unit);
    onScaleChange(inRecipeUnit === null ? null : inRecipeUnit / ingredient.quantity);
  };

  return (
    <div className="flex items-center gap-1.5">
      <NumberInput
        aria-label={`Amount of ${name}`}
        value={quantity}
        onValueChange={scaleToAmount}
        onFocusCapture={() => setAmountWhileEditing(scaledAmount)}
        onBlurCapture={() => setAmountWhileEditing(null)}
        className="w-16 border-transparent bg-secondary px-2 shadow-none"
      />
      <span className="text-sm">{unitLabel(unit)}</span>
    </div>
  );
}

/** Sub recipes open, scaled to the amount used. Everything else opens in the editor. */
function IngredientTitle({
  kitchen,
  recipe,
  ingredient,
  index,
  batches,
  isCookView,
}: Pick<IngredientLineProps, "kitchen" | "recipe" | "ingredient" | "index" | "isCookView"> & {
  batches: number | null;
}) {
  const name = ingredientName(kitchen, ingredient);
  const { item } = ingredient;
  const linkStyle = "font-semibold text-link";

  if (item.type === "subRecipe" && kitchen.recipes[item.recipeId]) {
    const href = recipeHref(item.recipeId, { scale: batches ?? 1, from: recipe.id });
    return (
      <Link href={href} className={linkStyle}>
        {name} ›
      </Link>
    );
  }
  if (isCookView) return <strong className="font-semibold">{name}</strong>;
  return (
    <Link href={editRecipeHref(recipe.id, index)} className={linkStyle}>
      {name} ›
    </Link>
  );
}

function YieldButton({
  kitchen,
  ingredient,
  onClick,
}: {
  kitchen: Kitchen;
  ingredient: RecipeIngredient;
  onClick: () => void;
}) {
  const { item, trimYield } = ingredient;
  const product = item.type === "product" ? kitchen.products[item.productId] : null;
  const canHaveYield =
    trimYield !== null || (product && shouldAskForYield(product, kitchen.yieldFoods));
  if (!canHaveYield) return null;
  return (
    <Button variant="secondary" size="xs" onClick={onClick} className="tabular-nums">
      {yieldPercentLabel(resolveTrimYield(kitchen.trimYields, trimYield))}
    </Button>
  );
}
