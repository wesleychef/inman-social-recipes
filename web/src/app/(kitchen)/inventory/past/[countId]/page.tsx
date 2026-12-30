import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/shared/page-header";
import { ClosedCount } from "@/features/inventory/components/closed-count";
import { requireManagerPage } from "@/server/access";
import { db } from "@/server/db/client";
import { fetchCount, fetchCountLines } from "@/server/repositories/inventory-counts";

export const metadata: Metadata = { title: "Past inventory" };

export default async function PastInventoryPage({
  params,
}: PageProps<"/inventory/past/[countId]">) {
  await requireManagerPage();
  const { countId } = await params;
  const count = await fetchCount(db, countId);
  if (!count) notFound();
  if (count.status === "open") redirect("/inventory");
  if (count.status === "canceled") redirect("/inventory/past");

  return (
    <>
      <BackLink href="/inventory/past">Past inventories</BackLink>
      <ClosedCount count={count} lines={await fetchCountLines(db, countId)} />
    </>
  );
}
