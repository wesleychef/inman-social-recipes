import type { Metadata } from "next";

import { BackLink, PageHeader } from "@/components/shared/page-header";
import { SUPPLIES_CATEGORY } from "@/domain/products";
import { SizesScreen } from "@/features/inventory/components/sizes-screen";
import { toSizeItems } from "@/features/inventory/inventory-item";
import { requireManagerPage } from "@/server/access";
import { getKitchen } from "@/server/kitchen";

export const metadata: Metadata = { title: "Sizes" };

export default async function SizesPage() {
  await requireManagerPage();
  const { products } = await getKitchen();
  const measurable = Object.values(products).filter(
    (product) => product.category !== SUPPLIES_CATEGORY,
  );
  return (
    <>
      <BackLink href="/inventory">Inventory</BackLink>
      <PageHeader
        title="Sizes"
        subtitle="How many per pound, per case and per cup. Tap one to change it."
      />
      <SizesScreen items={toSizeItems(measurable)} />
    </>
  );
}
