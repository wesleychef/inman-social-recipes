import type { Metadata } from "next";

import { BackLink, PageHeader } from "@/components/shared/page-header";
import { type InventoryCount, valueCountLines } from "@/domain/inventory-counts";
import {
  CanceledCountList,
  type PastCount,
  PastCountList,
} from "@/features/inventory/components/past-counts";
import { requireManagerPage } from "@/server/access";
import { db } from "@/server/db/client";
import { fetchCounts, fetchLinesByCount } from "@/server/repositories/inventory-counts";

export const metadata: Metadata = { title: "Past inventories" };

export default async function PastInventoriesPage() {
  await requireManagerPage();
  const counts = await fetchCounts(db);
  const linesByCount = await fetchLinesByCount(db);
  const withValue = (count: InventoryCount) => ({
    count,
    value: valueCountLines(linesByCount.get(count.id) ?? []),
  });
  const closed = counts
    .filter(({ status }) => status === "closed" || status === "unlocked")
    .map(withValue);
  const canceled = counts.filter(({ status }) => status === "canceled").map(withValue);

  return (
    <>
      <BackLink href="/inventory">Current inventory</BackLink>
      <PageHeader title="Past inventories" />
      <PastCountList counts={withChanges(closed)} />
      <CanceledCountList
        counts={canceled.map((count) => ({ ...count, changeFromPrevious: null }))}
      />
    </>
  );
}

/** Compares each count with the one before it. The list is newest first. */
function withChanges(counts: Omit<PastCount, "changeFromPrevious">[]): PastCount[] {
  return counts.map((current, index) => {
    // A count with nothing in it would make the change look like a huge jump.
    const previous = counts.slice(index + 1).find(({ value }) => value.countedItems > 0);
    const canCompare = previous !== undefined && current.value.countedItems > 0;
    return {
      ...current,
      changeFromPrevious: canCompare ? current.value.total - previous.value.total : null,
    };
  });
}
