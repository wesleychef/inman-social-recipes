import type { Metadata } from "next";

import { todayInKitchen } from "@/domain/format";
import { valueCountLines } from "@/domain/inventory-counts";
import { InventoryScreen } from "@/features/inventory/components/inventory-screen";
import { toInventoryItems } from "@/features/inventory/inventory-item";
import { requireManagerPage } from "@/server/access";
import { db } from "@/server/db/client";
import { getKitchen } from "@/server/kitchen";
import {
  fetchCountLines,
  fetchCounts,
  toFrozenCountLine,
} from "@/server/repositories/inventory-counts";
import { fetchSuppliers } from "@/server/repositories/products";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  await requireManagerPage();
  const { search, new: newItem } = await searchParams;
  const kitchen = await getKitchen();
  const counts = await fetchCounts(db);
  const openCount = counts.find((count) => count.status === "open") ?? null;
  const items = toInventoryItems(kitchen, openCount ? await fetchCountLines(db, openCount.id) : []);
  const initialSearch = typeof search === "string" ? search : "";

  return (
    <InventoryScreen
      // A search from voice control has to replace whatever was typed before.
      key={`${initialSearch} ${newItem}`}
      items={items}
      suppliers={await fetchSuppliers(db)}
      openCount={openCount}
      // Until a count is closed, it is worth what the items cost today.
      countValue={valueCountLines(
        items.map(({ product, countedQuantity }) => toFrozenCountLine(product, countedQuantity)),
      )}
      hasPastCounts={counts.some((count) => count.status !== "open")}
      today={todayInKitchen()}
      initialSearch={initialSearch}
      startsWithNewCount={newItem === "count"}
    />
  );
}
