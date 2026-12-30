import { beforeEach, describe, expect, it } from "vitest";

import { findPriceAlerts } from "@/domain/price-alerts";
import {
  deleteProduct,
  saveProduct,
  setProductArchived,
} from "@/features/inventory/product-actions";
import { toProductInput } from "@/features/inventory/product-values";
import { saveRecipe } from "@/features/recipes/actions";
import { removeSamples } from "@/features/samples/actions";
import { db } from "@/server/db/client";
import { writeProduct } from "@/server/repositories/products";
import { writeRecipes } from "@/server/repositories/recipes";

import {
  failWith,
  readKitchen,
  seedTestKitchen,
  succeed,
  testProducts,
  testRecipes,
  toRecipeInput,
} from "../helpers/kitchen-setup";

const [tomatoes] = testProducts;
beforeEach(seedTestKitchen);

/** Saves tomatoes with a different price, and optionally a different pack. */
function reprice(price: number, packQuantity = 10) {
  const input = toProductInput(tomatoes);
  input.offers = [{ ...input.offers[0], price, packQuantity }];
  return succeed(saveProduct(input, tomatoes.id));
}

describe("changing a price", () => {
  it("remembers the old price and raises an alert", async () => {
    await reprice(24);
    const [alert] = findPriceAlerts(await readKitchen());
    expect(alert).toMatchObject({ previousPrice: 20, changePercent: 20 });
  });

  it("doesn't raise a false alert when the pack size changed too", async () => {
    await reprice(90, 50);
    const kitchen = await readKitchen();
    expect(kitchen.products.tomatoes.offers[0].previousPrice).toBeNull();
    expect(findPriceAlerts(kitchen)).toEqual([]);
  });

  it("leaves the history alone when nothing about the price changed", async () => {
    await reprice(24);
    await reprice(24);
    expect((await readKitchen()).products.tomatoes.offers[0].previousPrice).toBe(20);
  });
});

describe("suppliers", () => {
  it("adds a new supplier once, whatever the capitals", async () => {
    const input = toProductInput(tomatoes);
    const offer = { ...input.offers[0], id: null };
    input.offers = [
      { ...offer, supplierName: "Green Market" },
      { ...offer, supplierName: "green market", price: 25 },
    ];
    const { product } = await succeed(saveProduct(input, tomatoes.id));
    const supplierIds = new Set(product.offers.map((saved) => saved.supplier?.id));
    expect(supplierIds.size).toBe(1);
  });

  it("never takes an offer away from another product", async () => {
    await succeed(saveProduct({ ...toProductInput(tomatoes), name: "Copied" }, null));
    const { products } = await readKitchen();
    expect(products.tomatoes.offers).toHaveLength(1);
  });

  it("removes offers that were taken off the form", async () => {
    await succeed(saveProduct({ ...toProductInput(tomatoes), offers: [] }, tomatoes.id));
    expect((await readKitchen()).products.tomatoes.offers).toEqual([]);
  });
});

describe("removing a product", () => {
  it("is refused while a recipe uses it", async () => {
    expect(await failWith(deleteProduct("tomatoes"))).toContain("Marinara");
    expect(await failWith(setProductArchived("tomatoes", true))).toContain("Marinara");
  });
});

describe("removing samples", () => {
  it("clears sample recipes and products, but keeps what your own recipes use", async () => {
    const [tomatoSample, pastaSample] = testProducts.map((product) => ({
      ...product,
      isSample: true,
    }));
    await writeProduct(db, tomatoSample);
    await writeProduct(db, pastaSample);
    await writeRecipes(
      db,
      testRecipes.map((recipe) => ({ ...recipe, isSample: true })),
    );
    const ownRecipe = toRecipeInput(testRecipes[0], { name: "My sauce" });
    const { recipe } = await succeed(saveRecipe(ownRecipe, null));

    await succeed(removeSamples());
    const kitchen = await readKitchen();
    expect(Object.keys(kitchen.recipes)).toEqual([recipe.id]);
    expect(Object.keys(kitchen.products)).toEqual(["tomatoes"]);
  });
});
