"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ListCard, Note } from "@/components/shared/lists";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatAmount, formatCount, formatMoney, formatPartialMoney } from "@/domain/format";
import { costRecipe } from "@/domain/recipe-costing";
import { ingredientName, isPlate, removeTypedStepNumbers } from "@/domain/recipes";
import { matchesSearch } from "@/domain/text";
import { resolveTrimYield, yieldPercentLabel } from "@/domain/trim-yields";
import type { Kitchen, Recipe } from "@/domain/types";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { restoreRecipe } from "../actions";
import type { HistoryItem } from "../history-item";
import { recipeHref } from "../links";

const ITEMS_BEFORE_SEARCH_SHOWS = 8;

interface HistoryListProps {
  items: HistoryItem[];
  kitchen: Kitchen;
  emptyMessage: string;
}

/** Saved copies of recipes. Tapping a name previews it, and one button brings it back. */
export function HistoryList({ items, kitchen, emptyMessage }: HistoryListProps) {
  const router = useRouter();
  const { run, isPending } = useKitchenAction();
  const [search, setSearch] = useState("");
  const [previewed, setPreviewed] = useState<HistoryItem | null>(null);
  if (items.length === 0) return <Note>{emptyMessage}</Note>;

  const bringBack = (item: HistoryItem) =>
    run(() => restoreRecipe(item.id), {
      onSuccess: ({ recipeId }) => router.push(recipeHref(recipeId)),
    });
  const visibleItems = items.filter(({ recipe }) =>
    matchesSearch(`${recipe.name} ${recipe.category}`, search),
  );

  return (
    <>
      {items.length > ITEMS_BEFORE_SEARCH_SHOWS && (
        <SearchField value={search} onChange={setSearch} placeholder="Search by name" />
      )}
      <ListCard>
        {visibleItems.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
            <div>
              <Button
                variant="link"
                className="h-auto p-0 font-semibold text-link"
                onClick={() => setPreviewed(item)}
              >
                {item.recipe.name} ›
              </Button>
              <p className="text-xs text-muted-foreground">
                {item.description}. {formatCount(item.daysLeft, "day")} left
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              disabled={isPending}
              onClick={() => bringBack(item)}
            >
              {restoreLabel(item)}
            </Button>
          </div>
        ))}
      </ListCard>
      {previewed && (
        <HistoryPreview
          item={previewed}
          kitchen={kitchen}
          onRestore={() => bringBack(previewed)}
          onClose={() => setPreviewed(null)}
        />
      )}
    </>
  );
}

function restoreLabel(item: HistoryItem): string {
  return item.isDeleted ? "Put back" : "Use this one";
}

interface HistoryPreviewProps {
  item: HistoryItem;
  kitchen: Kitchen;
  onRestore: () => void;
  onClose: () => void;
}

function HistoryPreview({ item, kitchen, onRestore, onClose }: HistoryPreviewProps) {
  const { recipe } = item;
  const steps = removeTypedStepNumbers(recipe.steps);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{recipe.name}</DialogTitle>
          <DialogDescription>
            {item.description}. {describeRecipe(kitchen, recipe)}
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-xl bg-muted">
          {recipe.ingredients.map((ingredient, index) => {
            const trimYield = resolveTrimYield(kitchen.trimYields, ingredient.trimYield);
            return (
              <li
                key={index}
                className="grid grid-cols-[84px_minmax(0,1fr)_auto] gap-2.5 px-3 py-2"
              >
                <span className="tabular-nums">
                  {formatAmount(ingredient.quantity, ingredient.unit)}
                </span>
                <span>{ingredientName(kitchen, ingredient)}</span>
                <span className="text-xs text-muted-foreground">
                  {trimYield && yieldPercentLabel(trimYield)}
                </span>
              </li>
            );
          })}
        </ul>
        {steps.length > 0 && (
          <ol className="list-decimal space-y-1 pl-6">
            {steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={onRestore}>{restoreLabel(item)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function describeRecipe(kitchen: Kitchen, recipe: Recipe): string {
  const { total, missingPriceCount } = costRecipe(kitchen, recipe);
  const makes = isPlate(recipe)
    ? formatCount(recipe.portions, "plate")
    : `makes ${formatAmount(recipe.batchQuantity, recipe.batchUnit)}`;
  const price = recipe.menuPrice ? `, menu price ${formatMoney(recipe.menuPrice)}` : "";
  const cost = formatPartialMoney(total, missingPriceCount);
  return `${recipe.category}, ${makes}${price}. Costs ${cost} at today’s prices.`;
}
