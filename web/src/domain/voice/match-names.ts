/** Matches spoken names to products, recipes and ingredients. */

import { ingredientName } from "../recipes";
import { normalizeText } from "../text";
import type { Kitchen, Product, Recipe } from "../types";

/** Words that carry no meaning in a command. */
const IGNORED_WORDS = new Set(
  "the a an of to me my for and with use choose pick select open show please whole fresh".split(
    " ",
  ),
);
/** Ignored in general, but they do tell two products apart: "milk, whole". */
const DISTINGUISHING_WORDS = ["whole", "fresh"];

const MINIMUM_SHARE_OF_WORDS = 0.6;
/** Matches this close to the best one are too similar to choose between. */
const TIE_MARGIN = 0.06;

export function meaningfulWords(text: string): string[] {
  return normalizeText(text)
    .split(" ")
    .filter((word) => word && !IGNORED_WORDS.has(word));
}

function identifyingWords(text: string): string[] {
  return normalizeText(text)
    .split(" ")
    .filter((word) => word && (!IGNORED_WORDS.has(word) || DISTINGUISHING_WORDS.includes(word)));
}

/** Products that could be what was said, best first. Several results mean it's unclear. */
export function matchProducts(products: Product[], spokenName: string): Product[] {
  const spokenWords = meaningfulWords(spokenName);
  if (spokenWords.length === 0) return [];

  const scored = products
    .map((product) => {
      const words = meaningfulWords(`${product.name} ${product.searchAliases ?? ""}`);
      const hits = spokenWords.filter((word) => words.includes(word)).length;
      const shareMatched = hits / spokenWords.length;
      if (shareMatched < MINIMUM_SHARE_OF_WORDS) return { product, score: 0 };

      const firstWordBonus = spokenWords.includes(words[0]) ? 0.1 : 0;
      const samplePenalty = product.isSample ? 0.5 : 0;
      return {
        product,
        score: shareMatched + (hits / words.length) * 0.05 + firstWordBonus - samplePenalty,
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);

  return scored
    .filter(({ score }) => scored[0].score - score < TIE_MARGIN)
    .map(({ product }) => product);
}

/**
 * The product that was named beyond doubt, or null. A count is only saved without asking
 * when the words are the whole name, or the part before the comma, of exactly one item.
 */
export function findExactProduct(products: Product[], spokenName: string): Product | null {
  const spokenWords = [...new Set(identifyingWords(spokenName))];
  if (spokenWords.length === 0) return null;

  const includesAll = (words: string[], required: string[]) =>
    required.every((word) => words.includes(word));
  const sameWords = (a: string[], b: string[]) => includesAll(a, b) && includesAll(b, a);

  const candidates = products.map((product) => ({
    product,
    fullName: identifyingWords(product.name),
    mainName: identifyingWords(product.name.split(",")[0]),
    aliases: identifyingWords(product.searchAliases ?? ""),
  }));

  // From strictest to loosest. The first rule that matches anything decides.
  const rules = [
    (candidate: (typeof candidates)[number]) => sameWords(candidate.fullName, spokenWords),
    (candidate: (typeof candidates)[number]) => sameWords(candidate.mainName, spokenWords),
    (candidate: (typeof candidates)[number]) =>
      includesAll(spokenWords, candidate.mainName) &&
      includesAll([...candidate.fullName, ...candidate.aliases], spokenWords),
  ];
  for (const rule of rules) {
    const matches = candidates.filter(rule);
    if (matches.length > 0) return matches.length === 1 ? matches[0].product : null;
  }
  return null;
}

/** The best match from a list of named things, or null when nothing is close enough. */
export function findBestMatch<T>(
  items: T[],
  nameOf: (item: T) => string,
  spokenText: string,
): T | null {
  const spokenWords = meaningfulWords(spokenText);
  let best: T | null = null;
  let bestScore = 0;

  for (const item of items) {
    const words = meaningfulWords(nameOf(item));
    const hits = spokenWords.filter((word) => words.includes(word)).length;
    if (hits === 0 || hits / spokenWords.length < MINIMUM_SHARE_OF_WORDS) continue;

    const score = hits / spokenWords.length + (hits / words.length) * 0.3;
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
}

/** Which ingredient of a recipe was named, or null. */
export function findIngredientIndex(
  kitchen: Kitchen,
  recipe: Recipe,
  spokenName: string,
): number | null {
  const searchText = (index: number) => {
    const ingredient = recipe.ingredients[index];
    const { item } = ingredient;
    const aliases =
      item.type === "product" ? (kitchen.products[item.productId]?.searchAliases ?? "") : "";
    return `${ingredientName(kitchen, ingredient)} ${aliases}`;
  };
  return findBestMatch([...recipe.ingredients.keys()], searchText, spokenName);
}
