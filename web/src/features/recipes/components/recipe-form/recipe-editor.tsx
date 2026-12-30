"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import type { Kitchen, Recipe, RecipeKind } from "@/domain/types";

import { KitchenCatalogProvider } from "../../kitchen-catalog";
import { recipeHref, recipeListHref } from "../../links";
import { createRecipeDraft, recipeToDraft } from "../../recipe-draft";
import { clearDraft, loadDraft, saveDraft } from "../../saved-draft";
import { RecipeForm } from "./recipe-form";

interface EditRecipeProps {
  kitchen: Kitchen;
  recipe: Recipe;
  focusIngredientIndex?: number;
}

export function EditRecipe({ kitchen, recipe, focusIngredientIndex }: EditRecipeProps) {
  const router = useRouter();
  const backToRecipe = () => router.push(recipeHref(recipe.id));
  return (
    <KitchenCatalogProvider kitchen={kitchen}>
      <RecipeForm
        initialDraft={recipeToDraft(kitchen, recipe)}
        recipeId={recipe.id}
        focusIngredientIndex={focusIngredientIndex}
        onSaved={backToRecipe}
        onCancel={backToRecipe}
      />
    </KitchenCatalogProvider>
  );
}

interface NewRecipeProps {
  kitchen: Kitchen;
  kind: RecipeKind;
  section?: string;
}

const subscribeToNothing = () => () => {};

/** Waits for the browser, because an unfinished recipe is stored there and not on the server. */
export function NewRecipe(props: NewRecipeProps) {
  const isInBrowser = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  return isInBrowser ? <NewRecipeInBrowser {...props} /> : null;
}

function NewRecipeInBrowser({ kitchen, kind, section }: NewRecipeProps) {
  const router = useRouter();
  const [savedDraft, setSavedDraft] = useState(() => loadDraft(kitchen));

  return (
    <KitchenCatalogProvider kitchen={kitchen}>
      {savedDraft && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-1.5 text-xs">
          This is the recipe you didn’t finish.
          <Button
            variant="link"
            size="sm"
            className="text-link"
            onClick={() => {
              clearDraft();
              setSavedDraft(null);
            }}
          >
            Start over
          </Button>
        </div>
      )}
      <RecipeForm
        // Starting over needs a fresh form, not the old one with new props.
        key={savedDraft ? "unfinished" : "blank"}
        initialDraft={savedDraft ?? createRecipeDraft(kind, { section })}
        recipeId={null}
        onDraftChange={saveDraft}
        onSaved={(recipe) => {
          clearDraft();
          router.push(recipeHref(recipe.id));
        }}
        onCancel={() => {
          clearDraft();
          router.push(recipeListHref(kind, section));
        }}
      />
    </KitchenCatalogProvider>
  );
}
