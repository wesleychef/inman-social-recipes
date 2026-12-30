import { describe, expect, it } from "vitest";

import { convertQuantity, toReadableAmount } from "@/domain/units";

describe("convertQuantity", () => {
  it("converts within a family", () => {
    expect(convertQuantity(2, "lb", "oz")).toBeCloseTo(32, 3);
    expect(convertQuantity(1, "gal", "qt")).toBeCloseTo(4, 3);
  });

  it("uses the product's weight to cross from volume to mass", () => {
    const honey = { gramsPerMl: 1.42 };
    expect(convertQuantity(1, "cup", "oz", honey)).toBeCloseTo(11.85, 2);
  });

  it("goes through grams to get from pieces to volume", () => {
    const garlic = { gramsPerEach: 5, gramsPerMl: 0.5748 };
    expect(convertQuantity(10, "ea", "ml", garlic)).toBeCloseTo(86.99, 2);
  });

  it("returns null when the weight it needs isn't known", () => {
    expect(convertQuantity(1, "cup", "lb")).toBeNull();
    expect(convertQuantity(1, "ea", "lb", { gramsPerMl: 1 })).toBeNull();
  });
});

describe("toReadableAmount", () => {
  it("moves up a unit when the result is clean", () => {
    expect(toReadableAmount(48, "tsp")).toMatchObject({ unit: "cup" });
    expect(toReadableAmount(32, "oz")).toMatchObject({ unit: "lb" });
  });

  it("keeps spoons and cups when moving up would be hard to measure", () => {
    expect(toReadableAmount(5, "tbsp")).toEqual({ quantity: 5, unit: "tbsp" });
  });
});
