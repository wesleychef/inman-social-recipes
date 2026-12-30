import type { Metadata } from "next";

import { RecipeBrowser } from "@/features/recipes/components/recipe-browser";
import { RecipeTools } from "@/features/recipes/components/recipe-tools";
import { parseRecipeKind } from "@/features/recipes/links";
import { toRecipeListItems } from "@/features/recipes/recipe-list-item";
import { isCookView } from "@/server/access";
import { db } from "@/server/db/client";
import { getKitchen } from "@/server/kitchen";
import { fetchRecipeHistory } from "@/server/repositories/recipes";

export const metadata: Metadata = { title: "Recipes" };

export default async function RecipesPage({ searchParams }: PageProps<"/recipes">) {
  const { kind, section } = await searchParams;
  const cookView = await isCookView();
  const kitchen = await getKitchen();
  const recipes = toRecipeListItems(kitchen, { includeCosts: !cookView });

  return (
    <>
      <RecipeBrowser
        recipes={recipes}
        kind={parseRecipeKind(kind)}
        section={typeof section === "string" ? section : null}
        canEdit={!cookView}
      />
      {!cookView && <RecipeTools trashCount={(await fetchRecipeHistory(db)).length} />}
    </>
  );
}
