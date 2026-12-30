import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/shared/page-header";
import { PreviousPageButton } from "@/components/shared/previous-page-button";
import { hidePrices } from "@/domain/cook-view";
import { countPlatesUsing, kitchenForRecipe } from "@/domain/recipes";
import { RecipeDetail } from "@/features/recipes/components/recipe-detail";
import { recipeListHref } from "@/features/recipes/links";
import { isCookView } from "@/server/access";
import { db } from "@/server/db/client";
import { getKitchen } from "@/server/kitchen";
import { fetchRecipeHistory } from "@/server/repositories/recipes";

type RecipePageProps = PageProps<"/recipes/[recipeId]">;

export async function generateMetadata({ params }: RecipePageProps): Promise<Metadata> {
  const { recipeId } = await params;
  const kitchen = await getKitchen();
  return { title: kitchen.recipes[recipeId]?.name ?? "Recipe" };
}

export default async function RecipePage({ params, searchParams }: RecipePageProps) {
  const { recipeId } = await params;
  const { from } = await searchParams;
  const kitchen = await getKitchen();
  const recipe = kitchen.recipes[recipeId];
  if (!recipe) notFound();

  const cookView = await isCookView();
  const history = cookView ? [] : await fetchRecipeHistory(db, recipeId);
  const recipeKitchen = kitchenForRecipe(cookView ? hidePrices(kitchen) : kitchen, recipeId);
  // A sub recipe opened from another recipe goes back there, with its scale intact.
  const openedFrom = typeof from === "string" ? kitchen.recipes[from] : undefined;

  return (
    <>
      {openedFrom ? (
        <PreviousPageButton>{openedFrom.name}</PreviousPageButton>
      ) : (
        <BackLink href={recipeListHref(recipe.kind, recipe.category)}>{recipe.category}</BackLink>
      )}
      <RecipeDetail
        kitchen={recipeKitchen}
        recipe={recipeKitchen.recipes[recipeId]}
        platesUsingIt={countPlatesUsing(kitchen, recipeId)}
        olderVersionCount={history.filter((entry) => entry.reason === "changed").length}
        isCookView={cookView}
      />
    </>
  );
}
