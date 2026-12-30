import { describe, expect, it } from "vitest";

import { type ArtifactExport, convertArtifactExport } from "../../scripts/artifact-format";
import { withKnownSize } from "../../scripts/reference-files";
import { buildProduct } from "../helpers/build-kitchen";

const source: ArtifactExport = {
  settings: { suppliers: { list: ["US Foods"] }, pricing: { target: 28 }, alerts: { pct: 4 } },
  products: {
    onions: {
      name: "Yellow onions",
      cat: "Produce",
      unit: "lb",
      gEach: 285,
      est: { e: "s" },
      cnt: "count-1",
      cq: 12,
      offers: {
        "us-foods": { vendor: "US Foods", packQty: 50, packUnit: "lb", price: 30, prev: 25 },
        o1: { vendor: "Other supplier", packQty: 1, packUnit: "lb", price: 2, no: true },
      },
    },
  },
  recipes: {
    jam: {
      name: "Onion jam",
      kind: "sub",
      cat: "Sauces",
      yQty: 2,
      yUnit: "qt",
      ings: [
        { pid: "onions", qty: 5, unit: "lb", form: "yellow-onions:diced" },
        { pid: "onions", qty: 1, unit: "lb", form: "=88" },
        { pid: "gone", qty: 1, unit: "oz" },
        { name: "Local honey", qty: 2, unit: "oz", pr: { price: 9, qty: 1, unit: "lb" } },
      ],
    },
  },
  order: { onions: { plan: 60 } },
  counts: { "count-1": { date: "2026-12-30", status: "open" } },
};

describe("convertArtifactExport", () => {
  const kitchen = convertArtifactExport(source, new Set(["yellow-onions:diced"]));

  it("carries over products, prices and trust in suppliers", () => {
    const [{ product }] = kitchen.products;
    expect(product).toMatchObject({ gramsPerEach: 285, eachWeightSource: "standard" });
    expect(product.offers).toMatchObject([
      { supplier: { name: "US Foods", isTrusted: true }, previousPrice: 25, approval: "default" },
      { supplier: null, approval: "rejected" },
    ]);
  });

  it("carries over every kind of ingredient", () => {
    const [jam] = kitchen.recipes;
    expect(jam.ingredients.map(({ item, trimYield }) => [item.type, trimYield])).toEqual([
      ["product", { type: "standard", trimYieldId: "yellow-onions:diced" }],
      ["product", { type: "custom", percent: 88 }],
      ["unpriced", null],
      ["recipeOnly", null],
    ]);
  });

  it("warns about ingredients it couldn't match", () => {
    expect(kitchen.warnings).toEqual([
      "Onion jam: an ingredient points at something that no longer exists.",
    ]);
  });

  it("turns planned amounts into packs, and finds what was counted so far", () => {
    expect(kitchen.packsByProduct).toEqual({ onions: 2 });
    expect(kitchen.counts[0].lines).toMatchObject([{ productId: "onions", quantity: 12 }]);
  });

  it("fills in settings that were never changed", () => {
    expect(kitchen.settings.priceAlertLimits).toMatchObject({
      changePercent: 4,
      expensiveChangePercent: 2,
    });
  });
});

describe("withKnownSize", () => {
  const known = new Map([
    [
      "honey",
      {
        gramsPerEach: null,
        gramsPerMl: null,
        eachWeightSource: null,
        cupWeightSource: "standard" as const,
      },
    ],
    [
      "garlic",
      {
        gramsPerEach: 5,
        gramsPerMl: 0.57,
        eachWeightSource: "standard" as const,
        cupWeightSource: "standard" as const,
      },
    ],
  ]);

  it("keeps a weight the product already had, and learns where it came from", () => {
    const honey = withKnownSize(buildProduct({ id: "honey", gramsPerMl: 1.42 }), known);
    expect(honey).toMatchObject({ gramsPerMl: 1.42, cupWeightSource: "standard" });
  });

  it("fills in what is missing, unless someone set the size themselves", () => {
    expect(withKnownSize(buildProduct({ id: "garlic" }), known).gramsPerEach).toBe(5);
    const weighed = buildProduct({ id: "garlic", gramsPerEach: 7, eachWeightSource: "manual" });
    expect(withKnownSize(weighed, known)).toEqual(weighed);
  });
});
