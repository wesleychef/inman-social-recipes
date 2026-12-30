import { describe, expect, it } from "vitest";

import { describeSize, eachSizeForDisplay, setCupWeight, setEachSize } from "@/domain/product-size";

import { buildOffer, buildProduct } from "../helpers/build-kitchen";

const sprouts = buildProduct({
  id: "sprouts",
  offers: [buildOffer({ packQuantity: 10, price: 30 })],
});

describe("product sizes", () => {
  it("stores what was typed as grams and shows it back the same way", () => {
    const sized = setEachSize(sprouts, "40", "per_case");
    expect(sized.gramsPerEach).toBeCloseTo(113.4, 1);
    expect(sized.eachWeightSource).toBe("manual");
    expect(eachSizeForDisplay(sized, "per_case")).toBe(40);
    expect(eachSizeForDisplay(sized, "oz")).toBe(4);
  });

  it("clears the size when the box is emptied", () => {
    const sized = setEachSize(setEachSize(sprouts, "4", "oz"), "", "oz");
    expect(sized).toMatchObject({ gramsPerEach: null, eachWeightSource: null });
  });

  it("assumes a liquid weighs the same as water, and marks that as an estimate", () => {
    const sized = setEachSize(sprouts, "8", "floz");
    expect(sized.gramsPerMl).toBe(1);
    expect(sized.cupWeightSource).toBe("estimate");
  });

  it("describes a size in plain facts", () => {
    const sized = setCupWeight(setEachSize(sprouts, "4", "oz"), "8", "oz");
    expect(describeSize(sized)).toBe(
      "4 per lb, $0.75 each, about 40 per case, 8 oz per cup, $1.50 a cup",
    );
  });
});
