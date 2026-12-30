import type { Metadata } from "next";

import { BackLink, PageHeader } from "@/components/shared/page-header";
import {
  RestorePointList,
  SaveRestorePointButton,
} from "@/features/restore-points/components/restore-point-list";
import { requireManagerPage } from "@/server/access";
import { db } from "@/server/db/client";
import { fetchRestorePoints, RESTORE_POINT_DAYS_KEPT } from "@/server/repositories/restore-points";

export const metadata: Metadata = { title: "Restore points" };

export default async function RestorePointsPage() {
  await requireManagerPage();
  return (
    <>
      <BackLink href="/recipes">Recipes</BackLink>
      <PageHeader
        title="Restore points"
        subtitle={`If something gets messed up, put it all back the way it was. A full copy is saved each day you use the app and kept ${RESTORE_POINT_DAYS_KEPT} days.`}
        actions={<SaveRestorePointButton />}
      />
      <RestorePointList points={await fetchRestorePoints(db)} />
    </>
  );
}
