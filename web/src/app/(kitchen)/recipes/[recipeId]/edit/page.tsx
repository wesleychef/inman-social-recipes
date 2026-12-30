import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ListCard } from "@/components/shared/lists";
import { PageHeader } from "@/components/shared/page-header";
import { parseNumber } from "@/domain/numbers";
import { EditRecipe } from "@/features/recipes/components/recipe-form/recipe-editor";
import { requireManagerPage } from "@/server/access";
import { getKitchen } from "@/server/kitchen";

export const metadata: Metadata = { title: "Edit recipe" };

export default async function EditRecipePage({
  params,
  searchParams,
}: PageProps<"/recipes/[recipeId]/edit">) {
  await requireManagerPage();
  const { recipeId } = await params;
  const { ingredient } = await searchParams;
  const kitchen = await getKitchen();
  const recipe = kitchen.recipes[recipeId];
  if (!recipe) notFound();

  return (
    <>
      <PageHeader title={`Edit ${recipe.name}`} />
      <ListCard className="overflow-visible p-4">
        <EditRecipe
          kitchen={kitchen}
          recipe={recipe}
          focusIngredientIndex={
            typeof ingredient === "string" ? (parseNumber(ingredient) ?? undefined) : undefined
          }
        />
      </ListCard>
    </>
  );
}
