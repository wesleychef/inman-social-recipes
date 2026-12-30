/** Commands that are mostly a name: a recipe, a yield, an ingredient or a product. */

import { findYieldsForProduct } from "../trim-yields";
import { findBestMatch, findIngredientIndex, meaningfulWords } from "./match-names";
import { type Command, reply, type VoiceIntent } from "./voice-types";

export function recognizeOpenRecipe(command: Command): VoiceIntent | null {
  return /^(open|show|go to)\b/.test(command.text) ? recognizeRecipeName(command) : null;
}

export function recognizeRecipeName({ text, kitchen }: Command): VoiceIntent | null {
  const recipe = findBestMatch(Object.values(kitchen.recipes), (candidate) => candidate.name, text);
  return (
    recipe && {
      type: "navigate",
      href: `/recipes/${recipe.id}`,
      reply: `opened ${recipe.name}`,
    }
  );
}

/** "Peeled and diced" picks that yield for the ingredient in the open recipe that has it. */
export function recognizeTrimYield({
  text,
  kitchen,
  openRecipe,
  context,
}: Command): VoiceIntent | null {
  if (!openRecipe || context.isCookView) return null;
  const spokenWords = meaningfulWords(text);
  let best: Extract<VoiceIntent, { type: "setTrimYield" }> | null = null;
  let mostWordsMatched = 1;

  openRecipe.ingredients.forEach((ingredient, ingredientIndex) => {
    const { item } = ingredient;
    const product = item.type === "product" ? kitchen.products[item.productId] : null;
    if (!product) return;

    const options = [
      { id: null, name: "as purchased", percent: 100 },
      ...findYieldsForProduct(product, kitchen.yieldFoods),
    ];
    for (const option of options) {
      const nameWords = meaningfulWords(option.name);
      const saidWholeName = nameWords.every((word) => spokenWords.includes(word));
      // One shared word is too weak: "sliced" alone would match half the list.
      if (!saidWholeName || nameWords.length <= mostWordsMatched) continue;

      mostWordsMatched = nameWords.length;
      best = {
        type: "setTrimYield",
        ingredientIndex,
        choice: option.id ? { type: "standard", trimYieldId: option.id } : null,
        reply: option.id ? `${option.name}, ${option.percent}% yield` : "as purchased",
      };
    }
  });
  return best;
}

/** Naming an ingredient of the open recipe opens its yield choices. */
export function recognizeIngredientName({
  text,
  kitchen,
  openRecipe,
  context,
}: Command): VoiceIntent | null {
  if (!openRecipe || context.isCookView) return null;
  const ingredientIndex = findIngredientIndex(kitchen, openRecipe, text);
  if (ingredientIndex === null) return null;
  const isProduct = openRecipe.ingredients[ingredientIndex].item.type === "product";
  return isProduct
    ? { type: "openYieldPicker", ingredientIndex, reply: "choose the yield" }
    : reply("found it in this recipe");
}

export function recognizeProductName({ text, products }: Command): VoiceIntent | null {
  const product = findBestMatch(
    products,
    (candidate) => `${candidate.name} ${candidate.searchAliases ?? ""}`,
    text,
  );
  if (!product) return null;
  const params = new URLSearchParams({ search: product.name });
  return {
    type: "navigate",
    href: `/inventory?${params}`,
    reply: `here’s ${product.name}`,
  };
}
