import { beforeEach, describe, expect, it } from "vitest";

import { setOrderPacks } from "@/features/ordering/actions";
import { deleteRecipe, saveRecipe, setMenuPrice } from "@/features/recipes/actions";
import {
  createRestorePoint,
  previewRestore,
  restoreKitchen,
} from "@/features/restore-points/actions";
import { deleteProduct, saveProduct } from "@/features/inventory/product-actions";
import { toProductInput } from "@/features/inventory/product-values";
import { db } from "@/server/db/client";
import { fetchOrderPacks } from "@/server/repositories/order-lines";
import { fetchRestorePoints } from "@/server/repositories/restore-points";

import { productLine } from "../helpers/build-kitchen";
import {
  readKitchen,
  seedTestKitchen,
  succeed,
  testProducts,
  testRecipes,
  toRecipeInput,
} from "../helpers/kitchen-setup";

beforeEach(seedTestKitchen);

async function restorePointId(reason: string): Promise<string> {
  const point = (await fetchRestorePoints(db)).find((candidate) => candidate.reason === reason);
  if (!point) throw new Error(`Expected a ${reason} restore point`);
  return point.id;
}

describe("restore points", () => {
  it("keeps one copy a day, from before the first change", async () => {
    await succeed(setMenuPrice("spaghetti", 25));
    await succeed(setMenuPrice("spaghetti", 26));
    expect(await fetchRestorePoints(db)).toHaveLength(1);

    await succeed(restoreKitchen(await restorePointId("daily"), "everything"));
    expect((await readKitchen()).recipes.spaghetti.menuPrice).toBe(18);
  });

  it("puts back everything, and takes out what was added since", async () => {
    const before = await readKitchen();
    await succeed(createRestorePoint());

    await succeed(deleteRecipe("spaghetti"));
    await succeed(saveRecipe(toRecipeInput(testRecipes[0], { name: "New sauce" }), null));
    await succeed(saveProduct({ ...toProductInput(testProducts[0]), name: "New item" }, null));
    await succeed(deleteProduct("pasta"));
    await succeed(setOrderPacks({ tomatoes: 4 }));

    const point = await restorePointId("manual");
    const { everything } = await succeed(previewRestore(point));
    expect(everything).toEqual([
      { singular: "recipe", plural: "recipes", putBack: 1, takenOut: 1 },
      { singular: "product", plural: "products", putBack: 1, takenOut: 1 },
      { singular: "order line", plural: "order lines", putBack: 0, takenOut: 1 },
    ]);

    await succeed(restoreKitchen(point, "everything"));
    expect(await readKitchen()).toEqual(before);
    expect(await fetchOrderPacks(db)).toEqual({});
  });

  it("can be undone, because today's version is saved first", async () => {
    await succeed(createRestorePoint());
    await succeed(setMenuPrice("spaghetti", 30));
    await succeed(restoreKitchen(await restorePointId("manual"), "everything"));
    await succeed(restoreKitchen(await restorePointId("before_restore"), "everything"));
    expect((await readKitchen()).recipes.spaghetti.menuPrice).toBe(30);
  });

  it("restores only recipes, bringing back products they need", async () => {
    await succeed(createRestorePoint());
    await succeed(deleteRecipe("spaghetti"));
    await succeed(deleteProduct("pasta"));
    await succeed(restoreKitchen(await restorePointId("manual"), "recipes"));

    const kitchen = await readKitchen();
    expect(kitchen.recipes.spaghetti).toEqual(testRecipes[1]);
    expect(kitchen.products.pasta).toEqual(testProducts[1]);
  });

  it("keeps a newer product that a recipe uses when restoring only products", async () => {
    await succeed(createRestorePoint());
    const { product } = await succeed(
      saveProduct({ ...toProductInput(testProducts[0]), name: "Basil" }, null),
    );
    const withBasil = toRecipeInput(testRecipes[1], {
      ingredients: [productLine(product.id, 1, "oz")],
    });
    await succeed(saveRecipe(withBasil, "spaghetti"));

    await succeed(restoreKitchen(await restorePointId("manual"), "products"));
    expect((await readKitchen()).products[product.id]).toBeDefined();
  });
});
