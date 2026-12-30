"use client";

import { LabeledField } from "@/components/shared/form-fields";
import { NumberInput } from "@/components/shared/number-input";
import { UnitSelect } from "@/components/shared/unit-select";
import { Button } from "@/components/ui/button";
import { isPlate } from "@/domain/recipes";
import type { Recipe } from "@/domain/types";
import { convertQuantity, type Unit, unitFamily, unitsInFamily } from "@/domain/units";
import { cn } from "@/lib/utils";

const SCALE_PRESETS = [
  { scale: 0.5, label: "½×" },
  { scale: 1, label: "1×" },
  { scale: 2, label: "2×" },
  { scale: 3, label: "3×" },
  { scale: 5, label: "5×" },
  { scale: 10, label: "10×" },
];

interface ScaleControlsProps {
  recipe: Recipe;
  scale: number;
  batchUnit: Unit;
  onScaleChange: (scale: number | null) => void;
  onBatchUnitChange: (unit: Unit) => void;
}

/** Scales a recipe by a multiplier, by plates, or by how much the batch should make. */
export function ScaleControls({
  recipe,
  scale,
  batchUnit,
  onScaleChange,
  onBatchUnitChange,
}: ScaleControlsProps) {
  const portions = recipe.portions || 1;
  const batchYield = convertQuantity(recipe.batchQuantity * scale, recipe.batchUnit, batchUnit);

  const scaleToYield = (quantity: number) => {
    const inRecipeUnit = convertQuantity(quantity, batchUnit, recipe.batchUnit);
    onScaleChange(inRecipeUnit === null ? null : inRecipeUnit / recipe.batchQuantity);
  };

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl bg-card px-3.5 py-2.5">
      <div
        role="group"
        aria-label="Scale"
        className="flex flex-1 basis-72 gap-0.5 rounded-xl bg-track p-0.5"
      >
        {SCALE_PRESETS.map((preset) => {
          const isActive = Math.abs(preset.scale - scale) < 1e-6;
          return (
            <Button
              key={preset.scale}
              variant="ghost"
              aria-pressed={isActive}
              onClick={() => onScaleChange(preset.scale)}
              className={cn("flex-1 px-1", isActive && "bg-white shadow-sm hover:bg-white")}
            >
              {preset.label}
            </Button>
          );
        })}
      </div>
      <div className="flex flex-1 basis-64 gap-2.5">
        <LabeledField label="Multiplier">
          {(id) => <NumberInput id={id} value={scale} onValueChange={onScaleChange} />}
        </LabeledField>
        {isPlate(recipe) ? (
          <LabeledField label="Plates">
            {(id) => (
              <NumberInput
                id={id}
                value={portions * scale}
                onValueChange={(plates) => onScaleChange(plates / portions)}
              />
            )}
          </LabeledField>
        ) : (
          <LabeledField label="Batch yield">
            {(id) => (
              <div className="flex gap-1.5">
                <NumberInput id={id} value={batchYield} onValueChange={scaleToYield} />
                <UnitSelect
                  value={batchUnit}
                  onChange={onBatchUnitChange}
                  units={unitsInFamily(unitFamily(recipe.batchUnit))}
                  aria-label="Yield unit"
                />
              </div>
            )}
          </LabeledField>
        )}
      </div>
    </div>
  );
}
