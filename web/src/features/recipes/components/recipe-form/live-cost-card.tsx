"use client";

import { LabeledField } from "@/components/shared/form-fields";
import { Stat } from "@/components/shared/lists";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber, formatPartialMoney, formatPercent } from "@/domain/format";
import { isValidPercent, parseNumber, parsePositiveNumber } from "@/domain/numbers";
import {
  costRecipe,
  foodCostPercent,
  priceForTarget,
  roundUpMenuPrice,
} from "@/domain/recipe-costing";

import { useKitchenCatalog } from "../../kitchen-catalog";
import { costableIngredients, type RecipeDraft } from "../../recipe-draft";

interface LiveCostCardProps {
  draft: RecipeDraft;
  onChange: (changes: Partial<RecipeDraft>) => void;
}

/** Keeps a running cost while a plate is being built, and suggests a menu price. */
export function LiveCostCard({ draft, onChange }: LiveCostCardProps) {
  const { kitchen } = useKitchenCatalog();
  const houseTarget = kitchen.settings.targetFoodCostPercent;
  const portions = parsePositiveNumber(draft.portions) ?? 1;
  const { total, missingPriceCount } = costRecipe(kitchen, {
    ingredients: costableIngredients(draft),
  });
  const costPerPlate = total / portions;

  const target = parseNumber(draft.targetFoodCostPercent) ?? houseTarget;
  const canRecommend = isValidPercent(target) && costPerPlate > 0;
  const exactPrice = canRecommend ? priceForTarget(costPerPlate, target) : null;
  const menuPrice = exactPrice === null ? null : roundUpMenuPrice(exactPrice);
  const typedPrice = parsePositiveNumber(draft.menuPrice);
  const percentAtTypedPrice = foodCostPercent(
    { total: costPerPlate, missingPriceCount },
    typedPrice,
  );
  const offersPrice = menuPrice !== null && missingPriceCount === 0 && menuPrice !== typedPrice;

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-muted px-3.5 py-2.5">
      <Stat label="Cost per plate" value={formatPartialMoney(costPerPlate, missingPriceCount)} />
      <LabeledField label="Target food cost" className="w-auto">
        {(id) => (
          <div className="flex items-center gap-1">
            <Input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              placeholder={formatNumber(houseTarget) || "–"}
              value={draft.targetFoodCostPercent}
              onChange={(event) => onChange({ targetFoodCostPercent: event.target.value })}
              className="w-16 bg-white"
            />
            %
          </div>
        )}
      </LabeledField>
      <Stat
        label="Recommended price"
        value={exactPrice === null ? "–" : formatPartialMoney(exactPrice, missingPriceCount)}
      />
      <Stat
        label="At your price"
        value={
          percentAtTypedPrice && percentAtTypedPrice > 0 ? formatPercent(percentAtTypedPrice) : "–"
        }
      />
      {offersPrice && (
        <Button
          type="button"
          className="rounded-full"
          onClick={() => onChange({ menuPrice: String(menuPrice) })}
        >
          Use ${menuPrice}
        </Button>
      )}
      {missingPriceCount > 0 && (
        <p className="w-full text-xs text-muted-foreground">
          Some ingredients have no price yet, so the real cost is higher.
        </p>
      )}
    </div>
  );
}
