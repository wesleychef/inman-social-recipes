/** Keeps restore points: one before the first change each day, plus any saved by hand. */

import { and, desc, eq, lt } from "drizzle-orm";

import { todayInKitchen } from "@/domain/format";
import { createReadableId } from "@/domain/text";

import type { DatabaseSession } from "../db/client";
import { restorePoints } from "../db/schema";
import { UserFacingError } from "../errors";
import { type KitchenSnapshot, takeSnapshot } from "./kitchen-snapshot";
import { removeExpiredHistory } from "./recipes";

export const RESTORE_POINT_DAYS_KEPT = 30;
const ONE_DAY_IN_MS = 24 * 60 * 60 * 1000;

type RestorePointRow = typeof restorePoints.$inferSelect;
/** Everything but the copy itself, which is large and only needed when restoring. */
export type RestorePointSummary = Omit<RestorePointRow, "snapshot">;

export async function fetchRestorePoints(session: DatabaseSession): Promise<RestorePointSummary[]> {
  const { id, reason, kitchenDate, createdAt, recipeCount, productCount } = restorePoints;
  return session
    .select({ id, reason, kitchenDate, createdAt, recipeCount, productCount })
    .from(restorePoints)
    .orderBy(desc(createdAt));
}

export async function fetchSnapshot(
  session: DatabaseSession,
  restorePointId: string,
): Promise<KitchenSnapshot> {
  const [row] = await session
    .select({ snapshot: restorePoints.snapshot })
    .from(restorePoints)
    .where(eq(restorePoints.id, restorePointId));
  if (!row) throw new UserFacingError("That restore point is gone. Nothing was changed.");
  return row.snapshot;
}

export async function createRestorePoint(
  session: DatabaseSession,
  reason: RestorePointRow["reason"],
): Promise<void> {
  const snapshot = await takeSnapshot(session);
  await session
    .insert(restorePoints)
    .values({
      id: createReadableId(reason),
      reason,
      kitchenDate: todayInKitchen(),
      recipeCount: snapshot.recipes.length,
      productCount: snapshot.products.filter((product) => !product.isArchived).length,
      snapshot,
    })
    // Two people making the day's first change at once still get one daily copy.
    .onConflictDoNothing();
}

/** Runs before every change, but only does something for the first one each day. */
export async function keepDailyRestorePoint(session: DatabaseSession): Promise<void> {
  const [existing] = await session
    .select({ id: restorePoints.id })
    .from(restorePoints)
    .where(and(eq(restorePoints.reason, "daily"), eq(restorePoints.kitchenDate, todayInKitchen())));
  if (existing) return;

  await createRestorePoint(session, "daily");
  await removeExpiredRestorePoints(session);
  await removeExpiredHistory(session);
}

async function removeExpiredRestorePoints(session: DatabaseSession): Promise<void> {
  const cutoff = new Date(Date.now() - RESTORE_POINT_DAYS_KEPT * ONE_DAY_IN_MS).toISOString();
  await session.delete(restorePoints).where(lt(restorePoints.createdAt, cutoff));
}
