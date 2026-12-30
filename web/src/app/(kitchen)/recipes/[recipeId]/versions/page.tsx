import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink, PageHeader } from "@/components/shared/page-header";
import { HistoryList } from "@/features/recipes/components/history-list";
import { toHistoryItem } from "@/features/recipes/history-item";
import { recipeHref } from "@/features/recipes/links";
import { requireManagerPage } from "@/server/access";
import { db } from "@/server/db/client";
import { getKitchen } from "@/server/kitchen";
import { fetchRecipeHistory } from "@/server/repositories/recipes";

export const metadata: Metadata = { title: "Older versions" };

export default async function RecipeVersionsPage({
  params,
}: PageProps<"/recipes/[recipeId]/versions">) {
  await requireManagerPage();
  const { recipeId } = await params;
  const kitchen = await getKitchen();
  const recipe = kitchen.recipes[recipeId];
  if (!recipe) notFound();
  const history = await fetchRecipeHistory(db, recipeId);

  return (
    <>
      <BackLink href={recipeHref(recipeId)}>{recipe.name}</BackLink>
      <PageHeader title="Older versions" subtitle={recipe.name} />
      <HistoryList
        items={history.filter((entry) => entry.reason === "changed").map(toHistoryItem)}
        kitchen={kitchen}
        emptyMessage="When you change this recipe, the old one is kept here with the date."
      />
    </>
  );
}
