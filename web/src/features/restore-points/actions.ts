"use server";

/** Saving restore points, and going back to one. */

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { parseInput, runKitchenAction, runKitchenQuery } from "@/server/kitchen-action";
import {
  applySnapshot,
  compareSnapshots,
  RESTORE_SCOPES,
  type RestoreChange,
  type RestoreScope,
  takeSnapshot,
} from "@/server/repositories/kitchen-snapshot";
import {
  createRestorePoint as writeRestorePoint,
  fetchSnapshot,
} from "@/server/repositories/restore-points";

const scopeSchema = z.enum(RESTORE_SCOPES);

export async function createRestorePoint(): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    await writeRestorePoint(transaction, "manual");
    return { message: "Restore point saved", data: undefined };
  });
}

/** Works out what each choice would change, without changing anything. */
export async function previewRestore(
  restorePointId: string,
): Promise<ActionResult<Record<RestoreScope, RestoreChange[]>>> {
  return runKitchenQuery(async (session) => {
    const target = await fetchSnapshot(session, restorePointId);
    const current = await takeSnapshot(session);
    return {
      everything: compareSnapshots(current, target, "everything"),
      recipes: compareSnapshots(current, target, "recipes"),
      products: compareSnapshots(current, target, "products"),
    };
  });
}

/** Goes back to a restore point. Today's version is kept first, so this can be undone too. */
export async function restoreKitchen(
  restorePointId: string,
  scope: RestoreScope,
): Promise<ActionResult> {
  return runKitchenAction(async (transaction) => {
    const validScope = parseInput(scopeSchema, scope);
    const snapshot = await fetchSnapshot(transaction, restorePointId);
    await writeRestorePoint(transaction, "before_restore");
    await applySnapshot(transaction, snapshot, validScope);
    return { message: "Everything is back the way it was", data: undefined };
  });
}
