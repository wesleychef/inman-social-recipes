import { beforeEach, describe, expect, it } from "vitest";

import {
  cancelCount,
  closeCount,
  correctCountLine,
  lockCount,
  recordStock,
  retrieveCount,
  startCount,
  undoRecordStock,
  unlockCount,
} from "@/features/inventory/count-actions";
import { saveProduct } from "@/features/inventory/product-actions";
import { toProductInput } from "@/features/inventory/product-values";
import { db } from "@/server/db/client";
import {
  fetchCount,
  fetchCountLines,
  fetchOpenCount,
} from "@/server/repositories/inventory-counts";

import {
  failWith,
  readKitchen,
  seedTestKitchen,
  succeed,
  testProducts,
} from "../helpers/kitchen-setup";

beforeEach(seedTestKitchen);

async function openCountId(): Promise<string> {
  const count = await fetchOpenCount(db);
  if (!count) throw new Error("Expected an open count");
  return count.id;
}

describe("counting", () => {
  it("updates stock and the open count together, and undoes both", async () => {
    await succeed(startCount("2026-12-30"));
    const { previous } = await succeed(recordStock("tomatoes", 12.5));
    expect((await readKitchen()).products.tomatoes.quantityOnHand).toBe(12.5);

    await succeed(undoRecordStock("tomatoes", previous));
    expect((await readKitchen()).products.tomatoes.quantityOnHand).toBe(0);
    expect(await fetchCountLines(db, await openCountId())).toEqual([]);
  });

  it("allows one open count, and one count per date", async () => {
    await succeed(startCount("2026-12-30"));
    expect(await failWith(startCount("2026-12-31"))).toContain("Close the open inventory");
    await succeed(closeCount(await openCountId()));
    expect(await failWith(startCount("2026-12-30"))).toContain("already an inventory");
  });

  it("rejects a date that isn't one", async () => {
    expect(await failWith(startCount("tomorrow"))).toBe("Pick a date.");
  });
});

describe("closing", () => {
  it("freezes prices, and lists what nobody counted", async () => {
    await succeed(startCount("2026-12-30"));
    await succeed(recordStock("tomatoes", 5));
    const countId = await openCountId();
    await succeed(closeCount(countId));

    const input = toProductInput(testProducts[0]);
    input.offers = [{ ...input.offers[0], price: 99 }];
    await succeed(saveProduct(input, "tomatoes"));

    const lines = await fetchCountLines(db, countId);
    expect(
      lines.map(({ productName, quantity, unitPrice }) => [productName, quantity, unitPrice]),
    ).toEqual([
      ["Pasta", null, 1.5],
      ["Tomatoes", 5, 2],
    ]);
  });

  it("only allows corrections while unlocked", async () => {
    await succeed(startCount("2026-12-30"));
    const countId = await openCountId();
    await succeed(closeCount(countId));
    await failWith(correctCountLine(countId, "pasta", { quantity: 3 }));

    await succeed(unlockCount(countId));
    await succeed(correctCountLine(countId, "pasta", { quantity: 3 }));
    await succeed(lockCount(countId));
    const lines = await fetchCountLines(db, countId);
    expect(lines.find((line) => line.productId === "pasta")?.quantity).toBe(3);
    expect((await fetchCount(db, countId))?.status).toBe("closed");
  });
});

describe("canceling", () => {
  it("puts the counts aside and brings them back with the stock", async () => {
    await succeed(startCount("2026-12-30"));
    await succeed(recordStock("tomatoes", 7));
    const countId = await openCountId();
    await succeed(cancelCount(countId));
    await succeed(recordStock("tomatoes", 1));

    await succeed(retrieveCount(countId));
    expect(await openCountId()).toBe(countId);
    expect((await readKitchen()).products.tomatoes.quantityOnHand).toBe(7);
  });
});
