import { describe, expect, it } from "vitest";

import type { TrimYield } from "@/domain/types";
import { listIngredientOptions } from "@/features/recipes/ingredient-options";

import { buildKitchen, buildProduct, buildRecipe } from "../helpers/build-kitchen";

describe("listIngredientOptions", () => {
  const kitchen = buildKitchen({
    products: [
      buildProduct({ id: "basil-oil", name: "Basil oil" }),
      buildProduct({ id: "honey", name: "Honey" }),
      buildProduct({ id: "bought-pesto", name: "Pesto" }),
    ],
    recipes: [buildRecipe({ id: "house-pesto", name: "Pesto", kind: "sub" })],
  });
  const questionsFor = (name: string) =>
    listIngredientOptions(kitchen, name, null).map(({ id, question }) => [id, question]);

  it("asks before linking a close match, because basil is not basil oil", () => {
    expect(questionsFor("basil")[0]).toEqual(["basil-oil", "Did you mean “Basil oil”?"]);
  });

  it("doesn't ask when the name is exact", () => {
    expect(questionsFor("honey")[0]).toEqual(["honey", null]);
  });

  it("asks when two items have exactly the same name", () => {
    const [first, second] = questionsFor("pesto");
    expect(first[1]).toBe("Did you mean “Pesto”?");
    expect(second[1]).toBe("Did you mean “Pesto”?");
  });

  it("asks about a cut, even when the product itself is clear", () => {
    const cleanedFilet: TrimYield = {
      id: "cleaned-filet",
      foodName: "Tenderloin",
      name: "Cleaned filet",
      percent: 60,
      source: "usda_food_buying_guide",
    };
    const kitchenWithCuts = buildKitchen({
      products: [buildProduct({ id: "tenderloin", name: "Beef tenderloin", category: "Meat" })],
      yieldFoods: [{ name: "Tenderloin", keywords: [["tenderloin"]], yields: [cleanedFilet] }],
      trimYields: { [cleanedFilet.id]: cleanedFilet },
    });
    const [cut] = listIngredientOptions(kitchenWithCuts, "beef tenderloin cleaned", null);
    expect(cut.question).toBe("Did you mean “Cleaned filet, Beef tenderloin”?");
  });

  it("doesn't ask about adding something new, which uses the name as typed", () => {
    expect(questionsFor("dragonfruit")).toEqual([
      ["new product", null],
      ["unpriced", null],
      ["new sub recipe", null],
    ]);
  });
});
