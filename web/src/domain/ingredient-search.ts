/** Search behind the ingredient box: reads what was typed and ranks what it could mean. */

import { parseNumber, roundTo } from "./numbers";
import { findBestApprovedOffer, findCostingOffer } from "./products";
import { canUseAsSubRecipe } from "./recipes";
import { normalizeText, toWords } from "./text";
import { findYieldsForProduct } from "./trim-yields";
import type { IngredientItem, Kitchen, Product, TrimYield } from "./types";
import type { Unit } from "./units";
import { SPOKEN_UNITS, unitWordPattern } from "./voice/spoken-amounts";

const MAX_RESULTS = 40;
const MAX_YIELD_RESULTS = 6;

export interface ParsedIngredientText {
  quantity: number | null;
  unit: Unit | null;
  name: string;
}

const LEADING_QUANTITY = String.raw`(\d+\s+\d+/\d+|\d+/\d+|\d*\.?\d+)`;
const INGREDIENT_PATTERN = new RegExp(
  String.raw`^\s*${LEADING_QUANTITY}\s*(?:(${unitWordPattern()})(?:s|es)?\b\.?\s*(?:of\s+)?)?(.*)$`,
  "i",
);
/** Halves, quarters, eighths and sixteenths. Anything else, like 16/20 shrimp, is a size. */
const MEASURING_FRACTION = /^[^/]*(\/([2348]|16))?$/;
const TWO_DIGIT_FRACTION = /^\s*\d\d+\//;
const QUANTITY_THEN_WORD = /^\s*[\d\s/.]+\s+\S/;

/** Splits "2 cups of flour" into an amount and a name. Without an amount, it's all name. */
export function parseIngredientText(text: string): ParsedIngredientText {
  const nameOnly = { quantity: null, unit: null, name: text.trim() };
  const match = text.match(INGREDIENT_PATTERN);
  if (!match) return nameOnly;

  const [, quantityText, unitWord, name] = match;
  const quantity = parseNumber(quantityText);
  const isMeasurement =
    quantity !== null &&
    quantity > 0 &&
    MEASURING_FRACTION.test(quantityText) &&
    !TWO_DIGIT_FRACTION.test(text) &&
    /[a-z]/i.test(name) &&
    (Boolean(unitWord) || QUANTITY_THEN_WORD.test(text));
  if (!isMeasurement) return nameOnly;

  return {
    quantity: roundTo(quantity, 4),
    unit: unitWord ? SPOKEN_UNITS[unitWord.toLowerCase()] : null,
    name: name.trim(),
  };
}

/** Prep words describe the knife work, not the food, so search ignores them. */
const PREP_WORD =
  /^(diced?|chopped|sliced?|minced?|fresh|grated|shredded|melted|julienned?|peeled|crushed|toasted|softened|roughly|finely|thinly)$/;
const FRESH_CATEGORIES = ["Produce", "Meat", "Seafood"];
const PROCESSED_WORDS = /powder|dried|granulated garlic|ice cream|packet/i;
const ASKED_FOR_PROCESSED = /powder|dried|granul|ice|packet/i;

/** Weights that decide the order of search results. Higher is a better match. */
const SCORE = {
  exactName: 9,
  aliasStartsWithSearch: 4,
  allWordsWhole: 3,
  nameStartsWithSearch: 1.5,
  firstWordMatches: 1,
  subRecipe: 0.5,
  hasApprovedPrice: 0.2,
  freshFood: 0.6,
  /** "Chopped onion" almost certainly means the vegetable. */
  freshFoodWithPrepWord: 2.5,
  processedPenalty: -3,
};

export interface IngredientMatch {
  item: Extract<IngredientItem, { type: "product" | "subRecipe" }>;
  name: string;
}

interface RankedMatch extends IngredientMatch {
  score: number;
  firstWordLength: number;
}

/**
 * Finds products and sub recipes for an ingredient line, best first.
 * `recipeId` is the recipe being edited, so it is never offered as its own ingredient.
 */
export function searchIngredients(
  kitchen: Kitchen,
  search: string,
  recipeId: string | null,
): IngredientMatch[] {
  const allTerms = toWords(search);
  const foodTerms = allTerms.filter((term) => !PREP_WORD.test(term));
  const terms = foodTerms.length > 0 ? foodTerms : allTerms;
  if (terms.length === 0) return [];
  const mentionsPrep = foodTerms.length > 0 && foodTerms.length < allTerms.length;

  const subRecipes = Object.values(kitchen.recipes)
    .filter((recipe) => canUseAsSubRecipe(kitchen, recipe.id, recipeId))
    .flatMap((recipe) => {
      const score = scoreName(terms, recipe.name, "");
      const item = { type: "subRecipe", recipeId: recipe.id } as const;
      return score === null ? [] : rank(item, recipe.name, score + SCORE.subRecipe);
    });

  const products = Object.values(kitchen.products).flatMap((product) => {
    const score = scoreName(terms, product.name, product.searchAliases ?? "");
    const item = { type: "product", productId: product.id } as const;
    return score === null
      ? []
      : rank(item, product.name, score + scoreProduct(product, search, mentionsPrep));
  });

  return [...subRecipes, ...products]
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.firstWordLength - b.firstWordLength ||
        a.name.length - b.name.length ||
        a.name.localeCompare(b.name),
    )
    .slice(0, MAX_RESULTS)
    .map(({ item, name }) => ({ item, name }));
}

function rank(item: IngredientMatch["item"], name: string, score: number): RankedMatch {
  return { item, name, score, firstWordLength: normalizeText(name).split(" ")[0].length };
}

/** Null when any search word matches nothing in the name or its aliases. */
function scoreName(terms: string[], name: string, aliases: string): number | null {
  const normalizedName = normalizeText(name);
  const normalizedAliases = normalizeText(aliases);
  const words = `${normalizedName} ${normalizedAliases}`.split(" ");
  if (!terms.every((term) => words.some((word) => word.startsWith(term)))) return null;

  const search = terms.join(" ");
  const wholeWordMatches = terms.filter((term) => words.includes(term)).length;
  let score = (wholeWordMatches * SCORE.allWordsWhole) / terms.length;
  if (normalizedName === search) score += SCORE.exactName;
  if (normalizedName.startsWith(search)) score += SCORE.nameStartsWithSearch;
  if (normalizedName.split(" ")[0].startsWith(terms[0])) score += SCORE.firstWordMatches;
  if (normalizedAliases.startsWith(search)) score += SCORE.aliasStartsWithSearch;
  return score;
}

function scoreProduct(product: Product, search: string, mentionsPrep: boolean): number {
  let score = findBestApprovedOffer(product) ? SCORE.hasApprovedPrice : 0;
  if (FRESH_CATEGORIES.includes(product.category)) {
    score += mentionsPrep ? SCORE.freshFoodWithPrepWord : SCORE.freshFood;
  }
  if (PROCESSED_WORDS.test(product.name) && !ASKED_FOR_PROCESSED.test(search)) {
    score += SCORE.processedPenalty;
  }
  return score;
}

export interface TrimmedProductMatch {
  product: Product;
  trimYield: TrimYield;
}

/** Finds a product and a cut in one go: "cleaned filet" gives tenderloin, cleaned filet. */
export function searchTrimmedProducts(kitchen: Kitchen, search: string): TrimmedProductMatch[] {
  const terms = toWords(search);
  if (terms.length === 0) return [];

  const startsAny = (words: string[], term: string) => words.some((word) => word.startsWith(term));
  const matches: (TrimmedProductMatch & { score: number })[] = [];

  for (const product of Object.values(kitchen.products)) {
    const productWords = toWords(`${product.name} ${product.searchAliases ?? ""}`);
    if (!terms.some((term) => startsAny(productWords, term))) continue;

    for (const trimYield of findYieldsForProduct(product, kitchen.yieldFoods)) {
      const yieldWords = toWords(trimYield.name);
      const everyTermMatches = terms.every(
        (term) => startsAny(productWords, term) || startsAny(yieldWords, term),
      );
      const namesTheCut = terms.some((term) => !startsAny(productWords, term));
      if (!everyTermMatches || !namesTheCut) continue;

      const termsInYield = terms.filter((term) => startsAny(yieldWords, term)).length;
      const approvedBonus = findBestApprovedOffer(product) ? SCORE.hasApprovedPrice : 0;
      const unitPrice = findCostingOffer(product)?.pricePerStockUnit ?? 99;
      matches.push({
        product,
        trimYield,
        // The price only breaks ties, so the cheaper of two equal matches comes first.
        score: termsInYield + approvedBonus - unitPrice / 1000,
      });
    }
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, MAX_YIELD_RESULTS);
}

/** The one item whose name is exactly what was typed. Several exact matches means asking. */
export function findExactIngredient(
  kitchen: Kitchen,
  search: string,
  recipeId: string | null,
): IngredientMatch | null {
  const target = normalizeText(search);
  const exact = searchIngredients(kitchen, search, recipeId).filter(
    (match) => normalizeText(match.name) === target,
  );
  return exact.length === 1 ? exact[0] : null;
}

/** The best guess for unlinked text, used to ask "did you mean?". Never linked on its own. */
export function suggestIngredientName(
  kitchen: Kitchen,
  search: string,
  recipeId: string | null,
): string | null {
  return (
    searchIngredients(kitchen, search, recipeId)[0]?.name ??
    searchTrimmedProducts(kitchen, search)[0]?.product.name ??
    null
  );
}
