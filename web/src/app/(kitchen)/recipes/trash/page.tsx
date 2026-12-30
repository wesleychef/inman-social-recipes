import type { Metadata } from "next";

import { BackLink, PageHeader, SectionHeading } from "@/components/shared/page-header";
import { EmptyTrashButton } from "@/features/recipes/components/empty-trash-button";
import { HistoryList } from "@/features/recipes/components/history-list";
import { toHistoryItem } from "@/features/recipes/history-item";
import { requireManagerPage } from "@/server/access";
import { db } from "@/server/db/client";
import { getKitchen } from "@/server/kitchen";
import { fetchRecipeHistory, HISTORY_DAYS_KEPT } from "@/server/repositories/recipes";

export const metadata: Metadata = { title: "Trash" };

export default async function TrashPage() {
  await requireManagerPage();
  const kitchen = await getKitchen();
  const items = (await fetchRecipeHistory(db)).map(toHistoryItem);

  return (
    <>
      <BackLink href="/recipes">Recipes</BackLink>
      <PageHeader
        title="Trash"
        subtitle={`Everything here is erased for good after ${HISTORY_DAYS_KEPT} days.`}
        actions={items.length > 0 && <EmptyTrashButton itemCount={items.length} />}
      />
      <SectionHeading>Deleted recipes</SectionHeading>
      <HistoryList
        items={items.filter((item) => item.isDeleted)}
        kitchen={kitchen}
        emptyMessage="No deleted recipes."
      />
      <SectionHeading>Older versions</SectionHeading>
      <HistoryList
        items={items.filter((item) => !item.isDeleted)}
        kitchen={kitchen}
        emptyMessage="When you change a recipe, the old one is kept here with the date."
      />
    </>
  );
}
