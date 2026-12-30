import { describe, expect, it } from "vitest";

import {
  checkRecipeForGuest,
  readGuestAllergy,
  splitAllergyPhrase,
  suggestGuestAllergies,
} from "@/domain/guest-allergies";
import type { Kitchen } from "@/domain/types";

import {
  buildFacts,
  buildKitchen,
  buildProduct,
  buildRecipe,
  productLine,
  subRecipeLine,
  unpricedLine,
} from "../helpers/build-kitchen";

const products = [
  buildProduct({ id: "butter" }),
  buildProduct({ id: "rice" }),
  buildProduct({ id: "ketchup" }),
  buildProduct({ id: "shallots", category: "Produce" }),
  buildProduct({ id: "mystery sauce" }),
];
const nutrition = [
  buildFacts({ productId: "butter", contains: ["milk"] }),
  buildFacts({ productId: "rice" }),
  buildFacts({ productId: "ketchup", labelReview: "allergens" }),
  buildFacts({ productId: "shallots" }),
];

function kitchenWith(...ingredients: Kitchen["recipes"][string]["ingredients"]): Kitchen {
  return buildKitchen({ products, nutrition, recipes: [buildRecipe({ id: "dish", ingredients })] });
}

function check(kitchen: Kitchen, food: string) {
  const allergy = readGuestAllergy(kitchen, food);
  if (!allergy) throw new Error(`"${food}" wasn't understood`);
  return checkRecipeForGuest(kitchen, kitchen.recipes.dish, [allergy]);
}

describe("checkRecipeForGuest", () => {
  it("clears a dish only when every ingredient is known", () => {
    expect(check(kitchenWith(productLine("rice", 1, "cup")), "dairy").status).toBe("canEat");
  });

  it("blocks a dish and says which ingredient is the reason", () => {
    const result = check(kitchenWith(productLine("butter", 1, "oz")), "dairy");
    expect(result.status).toBe("cannotEat");
    expect(result.blockedBy).toEqual([{ reason: "Milk", ingredients: ["butter"] }]);
  });

  it("finds allergens inside sub recipes", () => {
    const sauce = buildRecipe({
      id: "sauce",
      kind: "sub",
      ingredients: [productLine("butter", 1, "oz")],
    });
    const kitchen = kitchenWith(subRecipeLine("sauce", 1, "ea"));
    kitchen.recipes.sauce = sauce;
    expect(check(kitchen, "milk").status).toBe("cannotEat");
  });

  it.each([
    ["an item with no allergen facts", productLine("mystery sauce", 1, "oz")],
    ["plain text", unpricedLine("Edible flowers")],
    ["a label nobody has checked", productLine("ketchup", 1, "oz")],
  ])("asks to check first for %s", (_, ingredient) => {
    expect(check(kitchenWith(ingredient), "dairy").status).toBe("checkFirst");
  });

  it("never clears a dish with no ingredients", () => {
    expect(check(kitchenWith(), "dairy").status).toBe("checkFirst");
  });

  it("doesn't worry about water", () => {
    expect(check(kitchenWith(unpricedLine("Cold water")), "dairy").status).toBe("canEat");
  });

  it("covers close relatives of a food", () => {
    expect(check(kitchenWith(productLine("shallots", 1, "oz")), "onions").status).toBe("cannotEat");
  });

  it("stops trusting facts when a product is renamed", () => {
    const kitchen = kitchenWith(productLine("rice", 1, "cup"));
    kitchen.products.rice = { ...kitchen.products.rice, name: "Rice pilaf with butter" };
    expect(check(kitchen, "dairy").status).toBe("checkFirst");
  });
});

describe("understanding what was typed", () => {
  it("splits a sentence into foods", () => {
    expect(splitAllergyPhrase("She's severely allergic to dairy, shellfish and garlic")).toEqual([
      "dairy",
      "shellfish",
      "garlic",
    ]);
  });

  it("treats nut as both tree nuts and peanuts", () => {
    expect(readGuestAllergy(buildKitchen(), "nuts")).toMatchObject({
      allergens: ["tree_nuts", "peanuts"],
    });
  });

  it("admits when it doesn't know a food, and suggests one", () => {
    expect(readGuestAllergy(buildKitchen(), "shelfish")).toBeNull();
    expect(suggestGuestAllergies(buildKitchen(), "shelfish")[0]).toBe("shellfish");
  });
});
