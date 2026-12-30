import { describe, expect, it } from "vitest";

import {
  costPerServing,
  costRecipe,
  foodCostPercent,
  priceForTarget,
  roundUpMenuPrice,
} from "@/domain/recipe-costing";
import { recipeContains } from "@/domain/recipes";

import {
  buildKitchen,
  buildOffer,
  buildProduct,
  buildRecipe,
  newSupplier,
  productLine,
  subRecipeLine,
  unpricedLine,
} from "../helpers/build-kitchen";

const beef = buildProduct({
  id: "beef",
  offers: [buildOffer({ packQuantity: 10, price: 100 })],
});
const cream = buildProduct({
  id: "cream",
  stockUnit: "qt",
  offers: [buildOffer({ packQuantity: 12, packUnit: "qt", price: 48 })],
});
const unpriced = buildProduct({ id: "saffron" });

describe("costRecipe", () => {
  it("adds up ingredients in their stock units", () => {
    const recipe = buildRecipe({ id: "steak", ingredients: [productLine("beef", 8, "oz")] });
    const kitchen = buildKitchen({ products: [beef], recipes: [recipe] });
    expect(costRecipe(kitchen, recipe).total).toBeCloseTo(5);
  });

  it("buys more to make up for trim", () => {
    const halfIsTrimmed = { type: "custom", percent: 50 } as const;
    const recipe = buildRecipe({
      id: "steak",
      ingredients: [productLine("beef", 8, "oz", halfIsTrimmed)],
    });
    const kitchen = buildKitchen({ products: [beef], recipes: [recipe] });
    expect(costRecipe(kitchen, recipe).total).toBeCloseTo(10);
  });

  it("costs a sub recipe by the share of the batch that is used", () => {
    const sauce = buildRecipe({
      id: "sauce",
      kind: "sub",
      batchQuantity: 2,
      batchUnit: "qt",
      ingredients: [productLine("cream", 3, "qt")],
    });
    const plate = buildRecipe({ id: "pasta", ingredients: [subRecipeLine("sauce", 1, "cup")] });
    const kitchen = buildKitchen({ products: [cream], recipes: [sauce, plate] });
    expect(costRecipe(kitchen, plate).total).toBeCloseTo(1.5, 4);
  });

  it("counts what is missing instead of pretending the total is complete", () => {
    const recipe = buildRecipe({
      id: "risotto",
      ingredients: [
        productLine("cream", 1, "qt"),
        productLine("saffron", 1, "g"),
        unpricedLine("Water"),
      ],
    });
    const kitchen = buildKitchen({ products: [cream, unpriced], recipes: [recipe] });
    expect(costRecipe(kitchen, recipe)).toEqual({ total: 4, missingPriceCount: 1 });
  });

  it("uses the cheapest approved supplier, not just the cheapest", () => {
    const fish = buildProduct({
      id: "fish",
      offers: [
        buildOffer({ id: "cheap", supplier: newSupplier, price: 8 }),
        buildOffer({ id: "approved", price: 12 }),
      ],
    });
    const recipe = buildRecipe({ id: "fish-plate", ingredients: [productLine("fish", 1, "lb")] });
    const kitchen = buildKitchen({ products: [fish], recipes: [recipe] });
    expect(costRecipe(kitchen, recipe).total).toBe(12);
  });

  it("stops when recipes contain each other", () => {
    const a = buildRecipe({ id: "a", kind: "sub", ingredients: [subRecipeLine("b", 1, "ea")] });
    const b = buildRecipe({ id: "b", kind: "sub", ingredients: [subRecipeLine("a", 1, "ea")] });
    const kitchen = buildKitchen({ recipes: [a, b] });
    expect(costRecipe(kitchen, a).missingPriceCount).toBe(1);
    expect(recipeContains(kitchen, "a", "b")).toBe(true);
  });
});

describe("menu pricing", () => {
  it("divides the cost between portions", () => {
    const recipe = buildRecipe({
      id: "platter",
      portions: 4,
      ingredients: [productLine("beef", 2, "lb")],
    });
    const kitchen = buildKitchen({ products: [beef], recipes: [recipe] });
    expect(costPerServing(kitchen, recipe).total).toBe(5);
  });

  it("rounds up to a whole dollar, but not for a fraction of a cent", () => {
    expect(roundUpMenuPrice(priceForTarget(4.1, 25))).toBe(17);
    expect(roundUpMenuPrice(12.001)).toBe(12);
  });

  it("won't give a percent for an incomplete cost", () => {
    expect(foodCostPercent({ total: 5, missingPriceCount: 0 }, 20)).toBe(25);
    expect(foodCostPercent({ total: 5, missingPriceCount: 1 }, 20)).toBeNull();
    expect(foodCostPercent({ total: 5, missingPriceCount: 0 }, null)).toBeNull();
  });
});
