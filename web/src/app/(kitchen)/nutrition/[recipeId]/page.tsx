import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Note } from "@/components/shared/lists";
import { BackLink, PageHeader, SectionHeading } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { calculateNutrition } from "@/domain/nutrition";
import { joinNames } from "@/domain/text";
import { AllergenDetails } from "@/features/nutrition/components/allergen-details";
import { IngredientNutritionList } from "@/features/nutrition/components/ingredient-nutrition";
import { NutritionLabel } from "@/features/nutrition/components/nutrition-label";
import { recipeHref } from "@/features/recipes/links";
import { requireManagerPage } from "@/server/access";
import { getKitchen } from "@/server/kitchen";

export const metadata: Metadata = { title: "Nutrition" };

export default async function RecipeNutritionPage({ params }: PageProps<"/nutrition/[recipeId]">) {
  await requireManagerPage();
  const { recipeId } = await params;
  const kitchen = await getKitchen();
  const recipe = kitchen.recipes[recipeId];
  if (!recipe) notFound();
  const nutrition = calculateNutrition(kitchen, recipe);

  return (
    <>
      <BackLink href="/nutrition">Nutrition</BackLink>
      <PageHeader
        title={recipe.name}
        actions={
          <Button asChild variant="secondary" className="rounded-full">
            <Link href={recipeHref(recipe.id)}>Open recipe</Link>
          </Button>
        }
      />
      <NutritionLabel recipe={recipe} nutrition={nutrition} />
      {nutrition.notCounted.length > 0 && (
        <Note className="text-xs">
          <span className="text-destructive">
            Not counted yet: {joinNames(nutrition.notCounted)}.
          </span>{" "}
          The real numbers are higher.
        </Note>
      )}
      <SectionHeading>Allergens</SectionHeading>
      <AllergenDetails recipe={recipe} nutrition={nutrition} />
      <SectionHeading>By ingredient</SectionHeading>
      <IngredientNutritionList kitchen={kitchen} recipe={recipe} />
      <Note className="text-xs">
        Estimates from raw weights and USDA figures, not a lab test. Oil soaked up in the fryer
        isn’t counted. Shellfish here also covers oysters, mussels and octopus. Shared fryers,
        boards and pans can add allergens, so check labels and your kitchen before you tell a guest.
      </Note>
    </>
  );
}
