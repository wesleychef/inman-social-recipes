import type { Metadata } from "next";

import { GuestAllergyForm } from "@/features/nutrition/components/guest-allergy-form";
import { GuestAllergyResultsList } from "@/features/nutrition/components/guest-allergy-results";
import { NutritionBrowser } from "@/features/nutrition/components/nutrition-browser";
import { parseAllergyParam, runGuestAllergyCheck } from "@/features/nutrition/guest-allergy-search";
import { toNutritionListItems } from "@/features/nutrition/nutrition-list-item";
import { parseRecipeKind } from "@/features/recipes/links";
import { requireManagerPage } from "@/server/access";
import { getKitchen } from "@/server/kitchen";

export const metadata: Metadata = { title: "Nutrition" };

export default async function NutritionPage({ searchParams }: PageProps<"/nutrition">) {
  await requireManagerPage();
  const { allergies, kind } = await searchParams;
  const kitchen = await getKitchen();
  const entries = parseAllergyParam(allergies);
  const results = runGuestAllergyCheck(kitchen, entries);

  return (
    <>
      <GuestAllergyForm entries={entries} results={results} />
      {results.dishes && (
        <GuestAllergyResultsList dishes={results.dishes} servedCount={results.servedCount} />
      )}
      {entries.length === 0 && (
        <NutritionBrowser recipes={toNutritionListItems(kitchen)} kind={parseRecipeKind(kind)} />
      )}
    </>
  );
}
