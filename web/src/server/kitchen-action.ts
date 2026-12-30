import "server-only";

import { revalidatePath } from "next/cache";
import type { z } from "zod";

import type { ActionResult, ActionSuccess } from "@/lib/action-result";

import { assertCanEdit } from "./access";
import { db, type DatabaseSession, type Transaction } from "./db/client";
import { UserFacingError } from "./errors";
import { keepDailyRestorePoint } from "./repositories/restore-points";

const UNEXPECTED_ERROR = "That didn’t save. Check your connection and try again.";

/**
 * Wraps every change to the kitchen, so each server action gets the same protection:
 *
 * 1. Checks that this person may edit.
 * 2. Keeps a restore point before the first change of the day.
 * 3. Runs the work in one transaction, so a failure never leaves half a change behind.
 * 4. Refreshes what is on screen.
 *
 * Throw a `UserFacingError` inside `work` to cancel the change and show a message.
 */
export async function runKitchenAction<Data = undefined>(
  work: (transaction: Transaction) => Promise<Omit<ActionSuccess<Data>, "ok">>,
): Promise<ActionResult<Data>> {
  return toActionResult(async () => {
    await assertCanEdit();
    const success = await db.transaction(async (transaction) => {
      await keepDailyRestorePoint(transaction);
      return work(transaction);
    });
    // Prices and counts show up on almost every page, so all of them are refreshed.
    revalidatePath("/", "layout");
    return success;
  });
}

/** For actions that only look something up: no restore point, transaction or refresh. */
export async function runKitchenQuery<Data>(
  work: (session: DatabaseSession) => Promise<Data>,
): Promise<ActionResult<Data>> {
  return toActionResult(async () => {
    await assertCanEdit();
    return { data: await work(db) };
  });
}

async function toActionResult<Data>(
  work: () => Promise<Omit<ActionSuccess<Data>, "ok">>,
): Promise<ActionResult<Data>> {
  try {
    return { ok: true, ...(await work()) };
  } catch (error) {
    if (error instanceof UserFacingError) return { ok: false, error: error.message };
    console.error("Kitchen action failed", error);
    return { ok: false, error: UNEXPECTED_ERROR };
  }
}

/** Checks data from the browser. The first problem found becomes the message shown. */
export function parseInput<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new UserFacingError(result.error.issues[0]?.message ?? "Check what you entered.");
  }
  return result.data;
}
