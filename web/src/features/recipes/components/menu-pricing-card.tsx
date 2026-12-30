"use client";

import { toast } from "sonner";

import { LabeledField } from "@/components/shared/form-fields";
import { Stat } from "@/components/shared/lists";
import { NumberInput } from "@/components/shared/number-input";
import { Button } from "@/components/ui/button";
import { formatPartialMoney, formatPercent } from "@/domain/format";
import { isValidPercent } from "@/domain/numbers";
import {
  costPerServing,
  effectiveFoodCostTarget,
  priceForTarget,
  roundUpMenuPrice,
} from "@/domain/recipe-costing";
import type { Kitchen, Recipe } from "@/domain/types";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { setFoodCostTarget, setHouseFoodCostTarget, setMenuPrice } from "../actions";

/** Turns a target food cost into a menu price, with one tap to use it. */
export function MenuPricingCard({ kitchen, recipe }: { kitchen: Kitchen; recipe: Recipe }) {
  const { run, isPending } = useKitchenAction();
  const { settings } = kitchen;
  const target = effectiveFoodCostTarget(recipe, settings);
  const { total: costPerPlate, missingPriceCount } = costPerServing(kitchen, recipe);

  const canRecommend = isValidPercent(target) && costPerPlate > 0;
  const exactPrice = canRecommend ? priceForTarget(costPerPlate, target) : null;
  const menuPrice = exactPrice === null ? null : roundUpMenuPrice(exactPrice);
  const isPriceReady = menuPrice !== null && missingPriceCount === 0;

  const saveTarget = (percent: number | null) => {
    if (!isValidPercent(percent)) {
      toast.error("Enter a percent from 1 to 100");
      return;
    }
    if (percent === recipe.targetFoodCostPercent) return;
    const previous = recipe.targetFoodCostPercent;
    run(() => setFoodCostTarget(recipe.id, percent), {
      undo: () => setFoodCostTarget(recipe.id, previous),
    });
  };

  const applyRecommendedPrice = (price: number) => {
    const previous = recipe.menuPrice;
    run(() => setMenuPrice(recipe.id, price), { undo: () => setMenuPrice(recipe.id, previous) });
  };

  const applyTargetToNewDishes = (percent: number) => {
    const previous = settings.targetFoodCostPercent;
    run(() => setHouseFoodCostTarget(percent), { undo: () => setHouseFoodCostTarget(previous) });
  };

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-card px-3.5 py-2.5">
      <LabeledField label="Target food cost" className="w-auto">
        {(id) => (
          <div className="flex items-center gap-1">
            <NumberInput
              id={id}
              value={target}
              onCommit={saveTarget}
              placeholder="–"
              className="w-16 border-transparent bg-secondary shadow-none"
            />
            %
          </div>
        )}
      </LabeledField>
      <Stat
        label="Recommended price"
        value={exactPrice === null ? "–" : formatPartialMoney(exactPrice, missingPriceCount)}
      />
      {isPriceReady && recipe.menuPrice !== menuPrice && (
        <Button
          onClick={() => applyRecommendedPrice(menuPrice)}
          disabled={isPending}
          className="rounded-full"
        >
          Set price to ${menuPrice}
        </Button>
      )}
      <p className="w-full text-xs text-muted-foreground">
        {pricingHint({
          hasTarget: isValidPercent(target),
          costPerPlate,
          missingPriceCount,
          menuPrice,
        })}
      </p>
      {isValidPercent(target) && target !== settings.targetFoodCostPercent && (
        <Button
          variant="link"
          onClick={() => applyTargetToNewDishes(target)}
          disabled={isPending}
          className="h-auto p-0 font-semibold text-link"
        >
          Use {formatPercent(target)} on every new dish
        </Button>
      )}
    </div>
  );
}

function pricingHint({
  hasTarget,
  costPerPlate,
  missingPriceCount,
  menuPrice,
}: {
  hasTarget: boolean;
  costPerPlate: number;
  missingPriceCount: number;
  menuPrice: number | null;
}): string {
  if (!hasTarget) return "Type the food cost you want to run.";
  if (menuPrice === null) return "Add priced ingredients to get a price.";
  if (missingPriceCount > 0) {
    return "Some ingredients have no price yet, so the real price will be higher.";
  }
  return `At $${menuPrice} this dish runs ${formatPercent((costPerPlate / menuPrice) * 100)}.`;
}
