"use client";

import Link from "next/link";
import { useState } from "react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ListCard, Stat } from "@/components/shared/lists";
import { PageHeader, SectionHeading } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { formatCount, formatMoney, formatPartialMoney, formatPercent } from "@/domain/format";
import { calculateNutrition, summarizeAllergens } from "@/domain/nutrition";
import { costRecipe, findPricedItem, foodCostPercent } from "@/domain/recipe-costing";
import { isPlate, isServedOnMenu, removeTypedStepNumbers } from "@/domain/recipes";
import { priceAfterTrim } from "@/domain/trim-yields";
import type { Kitchen, Recipe, TrimYieldChoice } from "@/domain/types";
import { unitLabel } from "@/domain/units";
import { AllergenSummaryText } from "@/features/nutrition/components/allergen-summary";
import { useVoicePage } from "@/features/voice/voice-context";
import { useKitchenAction } from "@/hooks/use-kitchen-action";
import { useRouter } from "next/navigation";

import { deleteRecipe, restoreRecipe, setIngredientYield, setMenuStatus } from "../actions";
import { editRecipeHref, recipeListHref } from "../links";
import { useRecipeScale } from "../use-recipe-scale";
import { IngredientList } from "./ingredient-list";
import { MenuPricingCard } from "./menu-pricing-card";
import { ScaleControls } from "./scale-controls";
import { TrimYieldDialog } from "./trim-yield-dialog";

interface RecipeDetailProps {
  /** Only the part of the kitchen this recipe needs. */
  kitchen: Kitchen;
  recipe: Recipe;
  platesUsingIt: number;
  olderVersionCount: number;
  isCookView: boolean;
}

/** One recipe: what it costs, how to scale it and how to make it. */
export function RecipeDetail({
  kitchen,
  recipe,
  platesUsingIt,
  olderVersionCount,
  isCookView,
}: RecipeDetailProps) {
  const { scale, batchUnit, setScale, setBatchUnit } = useRecipeScale(recipe.batchUnit);
  const [yieldEditIndex, setYieldEditIndex] = useState<number | null>(null);
  useVoicePage({ scaleRecipe: setScale, openYieldPicker: setYieldEditIndex });

  const steps = removeTypedStepNumbers(recipe.steps);
  return (
    <>
      <PageHeader
        title={recipe.name}
        actions={
          !isCookView && (
            <Button asChild variant="secondary" className="rounded-full">
              <Link href={editRecipeHref(recipe.id)}>Edit</Link>
            </Button>
          )
        }
      />
      {!isCookView && (
        <CostSummary
          kitchen={kitchen}
          recipe={recipe}
          scale={scale}
          platesUsingIt={platesUsingIt}
        />
      )}
      {!isCookView && isPlate(recipe) && (
        <>
          <MenuStatus recipe={recipe} />
          <MenuPricingCard kitchen={kitchen} recipe={recipe} />
        </>
      )}
      <div className="rounded-xl bg-card px-3.5 py-2.5">
        <AllergenSummaryText
          summary={summarizeAllergens(recipe, calculateNutrition(kitchen, recipe))}
        />
      </div>
      <ScaleControls
        recipe={recipe}
        scale={scale}
        batchUnit={batchUnit}
        onScaleChange={setScale}
        onBatchUnitChange={setBatchUnit}
      />
      <IngredientList
        kitchen={kitchen}
        recipe={recipe}
        scale={scale}
        isCookView={isCookView}
        onScaleChange={setScale}
        onEditYield={setYieldEditIndex}
      />
      {steps.length > 0 && (
        <>
          <SectionHeading>{isPlate(recipe) ? "Plating" : "Method"}</SectionHeading>
          <ListCard>
            <ol className="list-decimal space-y-1 py-2.5 pr-3.5 pl-9">
              {steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </ListCard>
        </>
      )}
      {!isCookView && <RecipeFooter recipe={recipe} olderVersionCount={olderVersionCount} />}
      {yieldEditIndex !== null && (
        <IngredientYieldDialog
          kitchen={kitchen}
          recipe={recipe}
          ingredientIndex={yieldEditIndex}
          onClose={() => setYieldEditIndex(null)}
        />
      )}
    </>
  );
}

function CostSummary({
  kitchen,
  recipe,
  scale,
  platesUsingIt,
}: {
  kitchen: Kitchen;
  recipe: Recipe;
  scale: number;
  platesUsingIt: number;
}) {
  const { total, missingPriceCount } = costRecipe(kitchen, recipe, scale);
  const totalCost = formatPartialMoney(total, missingPriceCount);

  if (!isPlate(recipe)) {
    const costPerUnit = total / scale / recipe.batchQuantity;
    return (
      <StatRow>
        <Stat label="Batch cost" value={totalCost} />
        <Stat
          label={`Cost per ${unitLabel(recipe.batchUnit)}`}
          value={formatPartialMoney(costPerUnit, missingPriceCount)}
        />
        <Stat label="Used on" value={formatCount(platesUsingIt, "plate")} />
      </StatRow>
    );
  }

  const costPerPlate = total / (scale * (recipe.portions || 1));
  const percent = foodCostPercent({ total: costPerPlate, missingPriceCount }, recipe.menuPrice);
  return (
    <StatRow>
      <Stat label="Cost per plate" value={formatPartialMoney(costPerPlate, missingPriceCount)} />
      <Stat
        label="Menu price"
        value={recipe.menuPrice ? formatMoney(recipe.menuPrice) : "Not set"}
      />
      <Stat label="Food cost" value={percent === null ? "–" : formatPercent(percent)} />
      <Stat label="Total cost" value={totalCost} />
    </StatRow>
  );
}

function StatRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-7 gap-y-2 rounded-xl bg-card px-3.5 py-2.5">
      {children}
    </div>
  );
}

function MenuStatus({ recipe }: { recipe: Recipe }) {
  const { run, isPending } = useKitchenAction();
  const isOnMenu = isServedOnMenu(recipe);
  const toggle = () =>
    run(() => setMenuStatus(recipe.id, !isOnMenu), {
      undo: () => setMenuStatus(recipe.id, isOnMenu),
    });

  return (
    <div className="flex items-center gap-3 rounded-xl bg-card px-3.5 py-2">
      <Button
        variant="secondary"
        size="sm"
        aria-pressed={isOnMenu}
        onClick={toggle}
        disabled={isPending}
        className="rounded-full"
      >
        {isOnMenu ? "On the menu ✓" : "Off the menu"}
      </Button>
      <span className="text-xs text-muted-foreground">
        {isOnMenu ? "Included in the allergy check" : "Left out of the allergy check"}
      </span>
    </div>
  );
}

/** Changes one ingredient's yield without opening the whole recipe for editing. */
function IngredientYieldDialog({
  kitchen,
  recipe,
  ingredientIndex,
  onClose,
}: {
  kitchen: Kitchen;
  recipe: Recipe;
  ingredientIndex: number;
  onClose: () => void;
}) {
  const { run } = useKitchenAction();
  const ingredient = recipe.ingredients[ingredientIndex];
  const product = ingredient ? findPricedItem(kitchen, ingredient) : null;
  if (!product) return null;

  const save = (choice: TrimYieldChoice | null) => {
    const previous = ingredient.trimYield;
    run(() => setIngredientYield(recipe.id, ingredientIndex, choice), {
      undo: () => setIngredientYield(recipe.id, ingredientIndex, previous),
    });
  };

  return (
    <TrimYieldDialog
      kitchen={kitchen}
      product={product}
      value={ingredient.trimYield}
      describeCost={(percent) => {
        const price = priceAfterTrim(product, percent);
        return price === null ? "" : `${formatMoney(price)} / ${unitLabel(product.stockUnit)}`;
      }}
      onSelect={save}
      onClose={onClose}
    />
  );
}

function RecipeFooter({
  recipe,
  olderVersionCount,
}: {
  recipe: Recipe;
  olderVersionCount: number;
}) {
  const router = useRouter();
  const { run, isPending } = useKitchenAction();
  const moveToTrash = () =>
    run(() => deleteRecipe(recipe.id), {
      undo: ({ historyId }) => restoreRecipe(historyId),
      onSuccess: () => router.push(recipeListHref(recipe.kind)),
    });

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {olderVersionCount > 0 && (
        <Button asChild size="sm" className="bg-card text-link hover:bg-white">
          <Link href={`/recipes/${recipe.id}/versions`}>Older versions ({olderVersionCount})</Link>
        </Button>
      )}
      <ConfirmDialog
        trigger={
          <Button
            size="sm"
            disabled={isPending}
            className="bg-card text-destructive hover:bg-white"
          >
            Delete recipe
          </Button>
        }
        title={`Delete ${recipe.name}?`}
        description="It goes to the Trash. You can put it back for 90 days."
        cancelLabel="Keep it"
        confirmLabel="Move to Trash"
        onConfirm={moveToTrash}
      />
    </div>
  );
}
