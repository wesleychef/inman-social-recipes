import { beforeEach, describe, expect, it } from "vitest";

import { setProductArchived } from "@/features/inventory/product-actions";
import { deleteRecipe, restoreRecipe, saveRecipe, setMenuPrice } from "@/features/recipes/actions";
import { db } from "@/server/db/client";
import { fetchRecipeHistory } from "@/server/repositories/recipes";

import { productLine, subRecipeLine } from "../helpers/build-kitchen";
import { cookies } from "../helpers/integration-setup";
import {
  failWith,
  readKitchen,
  seedTestKitchen,
  succeed,
  testRecipes,
  toRecipeInput,
} from "../helpers/kitchen-setup";

const [marinara, spaghetti] = testRecipes;
beforeEach(seedTestKitchen);

describe("saving a recipe", () => {
  it("stores every kind of ingredient and reads it back unchanged", async () => {
    const input = toRecipeInput(spaghetti, {
      name: "House spaghetti",
      ingredients: [
        productLine("pasta", 4, "oz", { type: "custom", percent: 90 }),
        subRecipeLine("marinara", 1, "cup"),
        { item: { type: "unpriced", name: "Water" }, quantity: 1, unit: "qt", trimYield: null },
      ],
    });
    const { recipe } = await succeed(saveRecipe(input, null));
    expect((await readKitchen()).recipes[recipe.id]).toEqual(recipe);
    expect(recipe.ingredients).toEqual(input.ingredients);
  });

  it("keeps the old version when something changed, and only then", async () => {
    await succeed(saveRecipe(toRecipeInput(spaghetti), "spaghetti"));
    expect(await fetchRecipeHistory(db, "spaghetti")).toHaveLength(0);

    await succeed(saveRecipe(toRecipeInput(spaghetti, { menuPrice: 21 }), "spaghetti"));
    const [version] = await fetchRecipeHistory(db, "spaghetti");
    expect(version.recipe.menuPrice).toBe(18);
  });

  it("counts several quick price changes as one", async () => {
    await succeed(setMenuPrice("spaghetti", 19));
    await succeed(setMenuPrice("spaghetti", 20));
    const history = await fetchRecipeHistory(db, "spaghetti");
    expect(history).toHaveLength(1);
    expect(history[0].recipe.menuPrice).toBe(18);
  });

  it("won't let a recipe end up inside itself", async () => {
    const bolognese = toRecipeInput(marinara, {
      name: "Bolognese",
      ingredients: [subRecipeLine("marinara", 1, "qt")],
    });
    const { recipe } = await succeed(saveRecipe(bolognese, null));
    const loop = toRecipeInput(marinara, { ingredients: [subRecipeLine(recipe.id, 1, "qt")] });
    expect(await failWith(saveRecipe(loop, "marinara"))).toContain("ingredient of itself");
  });

  it("explains what is missing", async () => {
    expect(await failWith(saveRecipe(toRecipeInput(spaghetti, { name: " " }), null))).toContain(
      "Give the recipe a name",
    );
    expect(
      await failWith(saveRecipe(toRecipeInput(spaghetti, { ingredients: [] }), null)),
    ).toContain("at least one ingredient");
  });

  it("refuses changes in cook view", async () => {
    cookies.set("cook-view", "on");
    expect(await failWith(setMenuPrice("spaghetti", 1))).toContain("Cooks can’t change");
    expect((await readKitchen()).recipes.spaghetti.menuPrice).toBe(18);
  });
});

describe("deleting and bringing back", () => {
  it("won't delete a sub recipe that is still used", async () => {
    expect(await failWith(deleteRecipe("marinara"))).toContain("Spaghetti");
  });

  it("brings a recipe back along with the sub recipes it needs", async () => {
    const plate = await succeed(deleteRecipe("spaghetti"));
    await succeed(deleteRecipe("marinara"));
    expect(Object.keys((await readKitchen()).recipes)).toEqual([]);

    await succeed(restoreRecipe(plate.historyId));
    const { recipes } = await readKitchen();
    expect(recipes.spaghetti).toEqual(spaghetti);
    expect(recipes.marinara).toEqual(marinara);
    expect(await fetchRecipeHistory(db)).toHaveLength(0);
  });

  it("puts an archived product back on the list when a restored recipe uses it", async () => {
    const plate = await succeed(deleteRecipe("spaghetti"));
    await succeed(setProductArchived("pasta", true));
    expect((await readKitchen()).products.pasta).toBeUndefined();

    await succeed(restoreRecipe(plate.historyId));
    expect((await readKitchen()).products.pasta).toBeDefined();
  });
});
