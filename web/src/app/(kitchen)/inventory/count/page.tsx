import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BackLink } from "@/components/shared/page-header";
import { groupByCategory, sortByName } from "@/domain/products";
import { GuidedCount } from "@/features/inventory/components/guided-count";
import { requireManagerPage } from "@/server/access";
import { db } from "@/server/db/client";
import { getKitchen } from "@/server/kitchen";
import { fetchCountLines, fetchOpenCount } from "@/server/repositories/inventory-counts";

export const metadata: Metadata = { title: "Count" };

export default async function CountPage() {
  await requireManagerPage();
  const openCount = await fetchOpenCount(db);
  if (!openCount) redirect("/inventory?new=count");

  const { products } = await getKitchen();
  // Walking through by category matches how a walk-in or dry store is laid out.
  const productsInWalkingOrder = groupByCategory(sortByName(Object.values(products))).flatMap(
    (group) => group.items,
  );
  const countedAmounts = Object.fromEntries(
    (await fetchCountLines(db, openCount.id)).flatMap(({ productId, quantity }) =>
      quantity === null ? [] : [[productId, quantity]],
    ),
  );

  return (
    <>
      <BackLink href="/inventory">Inventory</BackLink>
      <GuidedCount products={productsInWalkingOrder} countedAmounts={countedAmounts} />
    </>
  );
}
