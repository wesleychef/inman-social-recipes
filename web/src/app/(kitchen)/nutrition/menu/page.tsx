import type { Metadata } from "next";

import { BackLink, PageHeader } from "@/components/shared/page-header";
import { sortByName } from "@/domain/products";
import { isPlate } from "@/domain/recipes";
import { MenuChecklist } from "@/features/nutrition/components/menu-checklist";
import { requireManagerPage } from "@/server/access";
import { getKitchen } from "@/server/kitchen";

export const metadata: Metadata = { title: "On the menu" };

export default async function MenuPage() {
  await requireManagerPage();
  const kitchen = await getKitchen();
  const dishes = sortByName(Object.values(kitchen.recipes))
    .filter(isPlate)
    .map(({ id, name, category, isOnMenu }) => ({ id, name, category, isOnMenu }));

  return (
    <>
      <BackLink href="/nutrition">Nutrition</BackLink>
      <PageHeader
        title="On the menu"
        subtitle="Turn off dishes you aren’t serving. The allergy check skips them."
      />
      <MenuChecklist dishes={dishes} />
    </>
  );
}
