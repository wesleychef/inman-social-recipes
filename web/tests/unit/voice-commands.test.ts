import { describe, expect, it } from "vitest";

import { interpretCommand } from "@/domain/voice/interpret-command";
import type { FullVoiceContext, VoiceIntent } from "@/domain/voice/voice-types";
import { normalizeSpeech } from "@/domain/voice/spoken-amounts";

import {
  buildKitchen,
  buildOffer,
  buildProduct,
  buildRecipe,
  productLine,
} from "../helpers/build-kitchen";

const butter = buildProduct({
  id: "butter",
  name: "Butter, unsalted",
  offers: [buildOffer({ packQuantity: 36, price: 140 })],
});
const kitchen = buildKitchen({
  products: [
    butter,
    buildProduct({ id: "whole-milk", name: "Milk, whole", stockUnit: "gal" }),
    buildProduct({ id: "skim-milk", name: "Milk, skim", stockUnit: "gal" }),
  ],
  recipes: [
    buildRecipe({
      id: "cake",
      name: "Butter cake",
      portions: 8,
      ingredients: [productLine("butter", 2, "lb")],
    }),
  ],
});

const counting: FullVoiceContext = {
  screen: "inventory",
  openRecipeId: null,
  inventoryView: "current",
  countingProductId: null,
  pendingQuestion: null,
  isCookView: false,
  hasOpenCount: true,
};
const readingRecipe: FullVoiceContext = {
  ...counting,
  screen: "recipes",
  openRecipeId: "cake",
};

function interpret(speech: string, context: Partial<FullVoiceContext> = {}): VoiceIntent {
  return interpretCommand(kitchen, speech, { ...counting, ...context })[0];
}

describe("normalizeSpeech", () => {
  it.each([
    ["twenty five pounds", "25 pound"],
    ["two and a half cases", "2.5 case"],
    ["three dozen", "36 each"],
    ["a case", "1 case"],
  ])("turns %s into digits", (speech, expected) => {
    expect(normalizeSpeech(speech)).toBe(expected);
  });
});

describe("counting by voice", () => {
  it("adds up mixed amounts in the stock unit", () => {
    expect(interpret("butter two cases and three pounds")).toMatchObject({
      type: "setStock",
      productId: "butter",
      quantity: 75,
    });
  });

  it("asks instead of guessing when two items fit", () => {
    const intent = interpret("milk 4 gallons");
    expect(intent.type).toBe("ask");
    if (intent.type !== "ask") return;
    expect(intent.question.options.map((option) => option.productId).sort()).toEqual([
      "skim-milk",
      "whole-milk",
    ]);
  });

  it("saves the amount from the question once it is answered", () => {
    const intent = interpret("milk 4 gallons");
    if (intent.type !== "ask") throw new Error("Expected a question");
    expect(interpret("skim milk", { pendingQuestion: intent.question })).toMatchObject({
      type: "setStock",
      productId: "skim-milk",
      quantity: 4,
    });
  });

  it("takes several items in one breath", () => {
    const intents = interpretCommand(kitchen, "butter 5 pounds, whole milk 2 gallons", counting);
    expect(intents.map((intent) => intent.type)).toEqual(["setStock", "setStock"]);
  });

  it("gives a bare amount to the item on screen", () => {
    expect(interpret("twelve", { countingProductId: "butter" })).toMatchObject({
      type: "setStock",
      productId: "butter",
      quantity: 12,
    });
    expect(interpret("skip", { countingProductId: "butter" })).toMatchObject({ step: "next" });
  });

  it("asks for an open inventory before counting", () => {
    expect(interpret("butter 5 pounds", { hasOpenCount: false })).toMatchObject({
      type: "navigate",
      href: "/inventory?new=count",
    });
  });
});

describe("recipes by voice", () => {
  it.each([
    ["double it", 2],
    ["scale by 1.5", 1.5],
    ["make 40 plates", 5],
    ["use 5 pounds of butter", 2.5],
  ])("scales for %s", (speech, scale) => {
    expect(interpret(speech, readingRecipe)).toMatchObject({ type: "scaleRecipe", scale });
  });

  it("opens recipes and sections by name", () => {
    expect(interpret("open butter cake")).toMatchObject({ href: "/recipes/cake" });
    expect(interpret("show vinaigrettes")).toMatchObject({
      href: "/recipes?kind=sub&section=Vinaigrettes",
    });
  });

  it("keeps cooks out of inventory and prices", () => {
    const cook = { ...readingRecipe, isCookView: true };
    expect(interpret("show inventory", cook).type).toBe("reply");
    expect(interpret("triple it", cook)).toMatchObject({ type: "scaleRecipe", scale: 3 });
  });
});
