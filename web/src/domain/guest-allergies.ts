/**
 * Works out which menu dishes a guest with allergies can eat.
 *
 * The rule throughout: a dish is only called safe when every ingredient is known and
 * clear. Anything uncertain goes to "check first", never to "can eat".
 */

import { ALLERGEN_LABELS, findNutritionFacts, isWater } from "./nutrition";
import { ingredientName, MAX_RECIPE_DEPTH } from "./recipes";
import { normalizeText } from "./text";
import { type Allergen, ALLERGENS, type Kitchen, type NutritionFacts, type Recipe } from "./types";

/** Words guests use for the nine common allergens. "Nut" covers tree nuts and peanuts. */
const ALLERGEN_WORDS: Record<Allergen, string[]> = {
  milk: ["milk", "dairy", "lactose", "casein", "whey", "cheese", "butter", "cream", "yogurt"],
  eggs: ["egg", "egg white", "egg yolk"],
  // prettier-ignore
  fish: [
    "fish", "finfish", "salmon", "tuna", "cod", "trout", "catfish", "swordfish", "anchovy",
    "anchovies", "halibut", "tilapia", "bass", "snapper", "caviar", "seafood",
  ],
  // prettier-ignore
  shellfish: [
    "shellfish", "shell fish", "crustacean", "mollusk", "mollusc", "shrimp", "prawn", "crab",
    "lobster", "crawfish", "crayfish", "oyster", "mussel", "clam", "scallop", "octopus",
    "squid", "calamari", "seafood",
  ],
  // prettier-ignore
  tree_nuts: [
    "tree nut", "nut", "almond", "walnut", "pecan", "cashew", "pistachio", "hazelnut",
    "pine nut", "macadamia", "brazil nut",
  ],
  peanuts: ["peanut", "nut", "groundnut"],
  wheat: ["wheat", "gluten", "celiac", "coeliac", "flour", "bread", "semolina"],
  soy: ["soy", "soya", "soybean", "tofu", "edamame", "soy sauce"],
  sesame: ["sesame", "tahini", "sesame seed", "sesame oil"],
};

/**
 * Other foods are found by ingredient name. A family also covers close relatives, because
 * a guest who reacts to onion usually reacts to shallot too.
 */
const ALLIUMS = ["onion", "shallot", "leek", "scallion", "chive"];
const FOOD_FAMILIES: Record<string, string[]> = {
  onion: ALLIUMS,
  allium: [...ALLIUMS, "garlic"],
  citrus: ["lemon", "lime", "orange", "grapefruit", "yuzu", "citrus"],
  // prettier-ignore
  pork: [
    "pork", "bacon", "pancetta", "prosciutto", "capocolla", "pepperoni", "salami",
    "mortadella", "sausage", "ham", "meatball",
  ],
  corn: ["corn", "cornstarch", "cornmeal", "polenta", "tortilla"],
  // prettier-ignore
  nightshade: [
    "tomato", "tomatillo", "marinara", "potato", "fry", "pepper", "jalapeno", "chile",
    "chili", "paprika", "cayenne", "eggplant", "tabasco",
  ],
  alcohol: ["wine", "mirin", "vanilla", "beer", "liquor"],
  mustard: ["mustard", "dijon"],
  sulfite: ["wine", "vinegar"],
  tomato: ["tomato", "marinara", "ketchup"],
  pepper: ["pepper", "jalapeno", "chile", "chili", "paprika", "cayenne", "pepperoncini"],
};

/** Grains a gluten-free guest must avoid that aren't wheat, so no allergen flag covers them. */
const OTHER_GLUTEN_WORDS = ["beer", "malt", "barley", "rye", "oat", "farro"];
const GLUTEN_REQUESTS = ["gluten", "celiac", "coeliac"];

export type GuestAllergy =
  /** One or more of the nine common allergens, checked against recorded facts. */
  | { type: "allergens"; label: string; query: string; allergens: Allergen[] }
  /** Any other food, checked by looking for its name in the ingredients. */
  | { type: "food"; label: string; query: string; words: string[] };

/** Normalizes to singular words, a little more aggressively than search does. */
function singularize(text: string): string {
  return normalizeText(text)
    .split(" ")
    .map((word) => word.replace(/ies?$/, "y").replace(/^(.{2,}[^s])s$/, "$1"))
    .join(" ")
    .trim();
}

function containsWord(text: string, word: string): boolean {
  return ` ${text} `.includes(` ${word} `);
}

/**
 * Splits what a server types, such as "she's allergic to dairy and shellfish", into
 * separate foods.
 */
export function splitAllergyPhrase(phrase: string): string[] {
  const fillerWords =
    /\b(is |are |am )?(severely |very )?allergic to\b|\ballerg(y|ies|ic)\b|\bintoleran(t|ce)\b|\b(no|free|the|guest|has|have|a|an|i|to|any|am|im|with|person|she|shes|he|hes|they|theyre)\b/g;
  return phrase
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(fillerWords, " ")
    .split(/[,;/&+\n.]|\band\b|\bor\b/)
    .map((food) => food.replace(/[-\s]+/g, " ").trim())
    .filter(Boolean);
}

/** Understands one food, or returns null when nothing in the kitchen matches it. */
export function readGuestAllergy(kitchen: Kitchen, food: string): GuestAllergy | null {
  const query = singularize(food);
  if (!query) return null;

  const allergens = ALLERGENS.filter((allergen) =>
    ALLERGEN_WORDS[allergen].some((word) => singularize(word) === query),
  );
  if (allergens.length > 0) {
    const isAllergenItself =
      allergens.length === 1 && singularize(ALLERGEN_LABELS[allergens[0]]) === query;
    const label = isAllergenItself ? ALLERGEN_LABELS[allergens[0]] : food;
    return { type: "allergens", label, query, allergens };
  }

  const family = FOOD_FAMILIES[query];
  if (family) return { type: "food", label: food, query, words: family.map(singularize) };
  return isFoodInKitchen(kitchen, query)
    ? { type: "food", label: food, query, words: [query] }
    : null;
}

/** Looks for a food by name even though the kitchen doesn't recognize it. */
export function readGuestAllergyAsTyped(food: string): GuestAllergy {
  const query = singularize(food);
  return { type: "food", label: food, query, words: [query] };
}

function isFoodInKitchen(kitchen: Kitchen, query: string): boolean {
  const isProduct = Object.values(kitchen.products).some((product) =>
    containsWord(singularize(`${product.name} ${product.searchAliases ?? ""}`), query),
  );
  if (isProduct) return true;
  return Object.values(kitchen.recipes).some((recipe) =>
    recipe.ingredients.some(
      ({ item }) =>
        (item.type === "unpriced" || item.type === "recipeOnly") &&
        containsWord(singularize(item.name), query),
    ),
  );
}

/** "dairy (milk)" for a word that maps to allergens, otherwise just the word. */
export function guestAllergyLabel(allergy: GuestAllergy): string {
  const label = allergy.label.toLowerCase();
  if (allergy.type === "food") return label;
  const names = allergy.allergens.map((allergen) => ALLERGEN_LABELS[allergen].toLowerCase());
  return names.includes(label) ? label : `${label} (${names.join(", ")})`;
}

/** Suggests known foods for a misspelled one, closest first. */
export function suggestGuestAllergies(kitchen: Kitchen, food: string): string[] {
  const query = singularize(food);
  const produceNames = Object.values(kitchen.products)
    .filter((product) => product.category === "Produce")
    .map((product) => singularize(product.name.split(",")[0]));
  const knownFoods = new Set([
    ...Object.values(ALLERGEN_WORDS).flat(),
    ...Object.keys(FOOD_FAMILIES),
    ...produceNames,
  ]);

  const allowedTypos = query.length > 5 ? 2 : 1;
  return [...knownFoods]
    .map((known) => {
      const word = singularize(known);
      const sharesAWord = query.split(" ").includes(word) || word.split(" ").includes(query);
      return { known, typos: sharesAWord ? 0 : editDistance(query, word) };
    })
    .filter(({ typos }) => typos <= allowedTypos)
    .sort((a, b) => a.typos - b.typos)
    .slice(0, 3)
    .map(({ known }) => known);
}

/** Levenshtein distance: how many letters to add, drop or change to turn `a` into `b`. */
function editDistance(a: string, b: string): number {
  let previousRow = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previousRow[j] + 1, row[j - 1] + 1, previousRow[j - 1] + substitutionCost);
    }
    previousRow = row;
  }
  return previousRow[b.length];
}

/** One line of a recipe after opening up its sub recipes. */
interface FlatIngredient {
  name: string;
  searchText: string;
  isSubRecipe: boolean;
  isKnown: boolean;
  facts: NutritionFacts | null;
}

function flattenIngredients(kitchen: Kitchen, recipe: Recipe, depth = 0): FlatIngredient[] {
  return recipe.ingredients.flatMap((ingredient): FlatIngredient[] => {
    const name = ingredientName(kitchen, ingredient);
    const { item } = ingredient;

    if (item.type === "subRecipe") {
      const subRecipe = kitchen.recipes[item.recipeId];
      const line = {
        name,
        searchText: singularize(name),
        isSubRecipe: true,
        isKnown: Boolean(subRecipe),
        facts: null,
      };
      const canOpen = subRecipe && depth < MAX_RECIPE_DEPTH;
      return canOpen ? [line, ...flattenIngredients(kitchen, subRecipe, depth + 1)] : [line];
    }

    if (item.type === "product") {
      const facts = findNutritionFacts(kitchen, item.productId);
      const aliases = kitchen.products[item.productId]?.searchAliases ?? "";
      const searchText = singularize(`${name} ${aliases}`);
      return [{ name, searchText, isSubRecipe: false, isKnown: facts !== null, facts }];
    }

    if (!name || isWater(name)) return [];
    const searchText = singularize(name);
    return [{ name, searchText, isSubRecipe: false, isKnown: false, facts: null }];
  });
}

/** Why a dish is blocked or needs checking, and which ingredients cause it. */
export interface AllergyReason {
  reason: string;
  ingredients: string[];
}

export interface GuestCheck {
  status: "canEat" | "checkFirst" | "cannotEat";
  blockedBy: AllergyReason[];
  toCheck: AllergyReason[];
}

/** Collects ingredient names under each reason, in the order they come up. */
class ReasonList {
  private readonly ingredientsByReason = new Map<string, Set<string>>();

  add(reason: string, ingredient?: string): void {
    const ingredients = this.ingredientsByReason.get(reason) ?? new Set<string>();
    if (ingredient) ingredients.add(ingredient);
    this.ingredientsByReason.set(reason, ingredients);
  }

  toArray(): AllergyReason[] {
    return [...this.ingredientsByReason].map(([reason, ingredients]) => ({
      reason,
      ingredients: [...ingredients],
    }));
  }
}

export function checkRecipeForGuest(
  kitchen: Kitchen,
  recipe: Recipe,
  allergies: GuestAllergy[],
): GuestCheck {
  const blocked = new ReasonList();
  const toCheck = new ReasonList();
  if (recipe.ingredients.length === 0) toCheck.add("No ingredients entered yet");

  for (const ingredient of flattenIngredients(kitchen, recipe)) {
    if (!ingredient.isKnown) toCheck.add("Not known", ingredient.name);
    for (const allergy of allergies) {
      if (allergy.type === "allergens") {
        checkAllergens(ingredient, allergy, blocked, toCheck);
      } else {
        checkFoodWords(ingredient, allergy, blocked, toCheck);
      }
    }
  }

  const blockedBy = blocked.toArray();
  const reasonsToCheck = toCheck.toArray();
  const uncertain = reasonsToCheck.length > 0 ? "checkFirst" : "canEat";
  return {
    status: blockedBy.length > 0 ? "cannotEat" : uncertain,
    blockedBy,
    toCheck: reasonsToCheck,
  };
}

function checkAllergens(
  { facts, name, searchText }: FlatIngredient,
  allergy: Extract<GuestAllergy, { type: "allergens" }>,
  blocked: ReasonList,
  toCheck: ReasonList,
): void {
  if (facts) {
    for (const allergen of allergy.allergens) {
      const label = ALLERGEN_LABELS[allergen];
      if (facts.contains.includes(allergen)) {
        blocked.add(label, name);
      } else if (facts.checkLabelFor.includes(allergen) || facts.isBlend) {
        toCheck.add(`Check label for ${label.toLowerCase()}`, name);
      } else if (facts.labelReview === "allergens") {
        toCheck.add("Label not checked yet", name);
      }
    }
  }

  const asksAboutGluten = GLUTEN_REQUESTS.some((word) => allergy.query.includes(word));
  if (asksAboutGluten && OTHER_GLUTEN_WORDS.some((word) => containsWord(searchText, word))) {
    toCheck.add("Check label for gluten", name);
  }
}

function checkFoodWords(
  { facts, name, searchText, isSubRecipe }: FlatIngredient,
  allergy: Extract<GuestAllergy, { type: "food" }>,
  blocked: ReasonList,
  toCheck: ReasonList,
): void {
  if (allergy.words.some((word) => containsWord(searchText, word))) {
    // A sub recipe's name only hints at what is inside. Its own ingredients decide.
    (isSubRecipe ? toCheck : blocked).add(allergy.label, name);
  } else if (facts && facts.labelReview !== "none") {
    toCheck.add(`Check label for ${allergy.label.toLowerCase()}`, name);
  }
}
