import type { Metadata } from "next";

import { ListCard } from "@/components/shared/lists";
import { PageHeader } from "@/components/shared/page-header";
import { NewRecipe } from "@/features/recipes/components/recipe-form/recipe-editor";
import { parseRecipeKind } from "@/features/recipes/links";
import { requireManagerPage } from "@/server/access";
import { getKitchen } from "@/server/kitchen";

export const metadata: Metadata = { title: "New recipe" };

export default async function NewRecipePage({ searchParams }: PageProps<"/recipes/new">) {
  await requireManagerPage();
  const { kind, section } = await searchParams;
  return (
    <>
      <PageHeader title="New recipe" />
      <ListCard className="overflow-visible p-4">
        <NewRecipe
          kitchen={await getKitchen()}
          kind={parseRecipeKind(kind)}
          section={typeof section === "string" ? section : undefined}
        />
      </ListCard>
    </>
  );
}
