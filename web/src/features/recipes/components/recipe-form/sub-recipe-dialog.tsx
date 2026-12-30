"use client";

import { useState } from "react";

import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatAmount } from "@/domain/format";
import { sortByName } from "@/domain/products";
import { canUseAsSubRecipe } from "@/domain/recipes";
import { matchesSearch } from "@/domain/text";
import type { Recipe } from "@/domain/types";

import { ingredientPriceText } from "../../ingredient-options";
import { useKitchenCatalog } from "../../kitchen-catalog";

interface SubRecipeDialogProps {
  recipeId: string | null;
  onChoose: (recipe: Recipe) => void;
  onMakeNew: () => void;
  onClose: () => void;
}

/** Picks a sub recipe to add, or starts a new one. */
export function SubRecipeDialog({ recipeId, onChoose, onMakeNew, onClose }: SubRecipeDialogProps) {
  const { kitchen } = useKitchenCatalog();
  const [search, setSearch] = useState("");
  const choices = sortByName(Object.values(kitchen.recipes)).filter(
    (recipe) =>
      canUseAsSubRecipe(kitchen, recipe.id, recipeId) &&
      matchesSearch(`${recipe.name} ${recipe.category}`, search),
  );

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a sub recipe</DialogTitle>
          <DialogDescription>Make a new one, or pick one you’ve already made.</DialogDescription>
        </DialogHeader>
        <Button onClick={onMakeNew}>+ Make a new sub recipe</Button>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search sub recipes"
          className="bg-secondary"
        />
        <div className="max-h-[45dvh] divide-y overflow-y-auto rounded-xl bg-muted">
          {choices.length === 0 && (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">
              No match. Make a new one above.
            </p>
          )}
          {choices.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              onClick={() => onChoose(recipe)}
              className="block w-full px-3 py-2 text-left hover:bg-accent"
            >
              {recipe.name}
              <span className="block text-xs text-muted-foreground">
                {recipe.category}, makes {formatAmount(recipe.batchQuantity, recipe.batchUnit)}.{" "}
                {ingredientPriceText(kitchen, { type: "subRecipe", recipeId: recipe.id })}
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
