import { describe, expect, it } from "vitest";

import {
  findExactIngredient,
  parseIngredientText,
  searchIngredients,
  suggestIngredientName,
} from "@/domain/ingredient-search";

import { buildKitchen, buildProduct, buildRecipe, subRecipeLine } from "../helpers/build-kitchen";

describe("parseIngredientText", () => {
  it.each([
    ["2 cups flour", { quantity: 2, unit: "cup", name: "flour" }],
    ["1 1/2 lbs of butter", { quantity: 1.5, unit: "lb", name: "butter" }],
    ["3 eggs", { quantity: 3, unit: null, name: "eggs" }],
    ["flour", { quantity: null, unit: null, name: "flour" }],
  ])("reads %s", (text, expected) => {
    expect(parseIngredientText(text)).toEqual(expected);
  });

  it("knows that 16/20 shrimp is a size, not an amount", () => {
    expect(parseIngredientText("16/20 shrimp").quantity).toBeNull();
  });
});

describe("searchIngredients", () => {
  const kitchen = buildKitchen({
    products: [
      buildProduct({ id: "1", name: "Onion powder", category: "Spices" }),
      buildProduct({ id: "2", name: "Yellow onions", category: "Produce" }),
      buildProduct({ id: "3", name: "Green onions", searchAliases: "scallions" }),
    ],
    recipes: [
      buildRecipe({ id: "jam", name: "Onion jam", kind: "sub" }),
      buildRecipe({
        id: "burger-sauce",
        name: "Burger sauce",
        kind: "sub",
        ingredients: [subRecipeLine("jam", 1, "oz")],
      }),
    ],
  });
  const names = (search: string, recipeId: string | null = null) =>
    searchIngredients(kitchen, search, recipeId).map((match) => match.name);

  it("takes prep words as a sign that the fresh item is meant", () => {
    const products = names("chopped onion").filter((name) => name !== "Onion jam");
    expect(products).toEqual(["Yellow onions", "Green onions", "Onion powder"]);
  });

  it("finds items by their other names", () => {
    expect(names("scallion")).toEqual(["Green onions"]);
  });

  it("never offers a recipe as an ingredient of itself, even indirectly", () => {
    expect(names("burger sauce", "jam")).toEqual([]);
    expect(names("onion jam", "jam")).not.toContain("Onion jam");
  });

  it("links an exact name, but only suggests a close one", () => {
    expect(findExactIngredient(kitchen, "yellow onion", null)?.name).toBe("Yellow onions");
    expect(findExactIngredient(kitchen, "onion", null)).toBeNull();
    expect(suggestIngredientName(kitchen, "onion", null)).not.toBeNull();
  });
});
