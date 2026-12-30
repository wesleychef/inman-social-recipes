/**
 * A recipe while someone is typing it. Everything is text, because "1/" and "" are normal
 * halfway through typing. `draftToInput` turns it into real values when it's time to save.
 */

import { formatNumber } from "@/domain/format";
import { parseIngredientText, suggestIngredientName } from "@/domain/ingredient-search";
import { isValidPercent, parseNumber, parsePositiveNumber } from "@/domain/numbers";
import { ingredientName, RECIPE_SECTIONS } from "@/domain/recipes";
import type {
  IngredientItem,
  Kitchen,
  Recipe,
  RecipeIngredient,
  RecipeKind,
  TrimYieldChoice,
} from "@/domain/types";
import type { Unit } from "@/domain/units";

import type { RecipeInput } from "./recipe-input";

export interface IngredientDraft {
  /** Identifies the row on screen while rows are added and removed. */
  key: string;
  text: string;
  /** Null until the text is linked to a product, sub recipe, or "use without a price". */
  item: IngredientItem | null;
  quantity: string;
  unit: Unit;
  trimYield: TrimYieldChoice | null;
}

export interface RecipeDraft {
  name: string;
  kind: RecipeKind;
  category: string;
  batchQuantity: string;
  batchUnit: Unit;
  portions: string;
  menuPrice: string;
  targetFoodCostPercent: string;
  steps: string;
  ingredients: IngredientDraft[];
}

export function createIngredientDraft(values: Partial<IngredientDraft> = {}): IngredientDraft {
  return {
    key: crypto.randomUUID(),
    text: "",
    item: null,
    quantity: "",
    unit: "lb",
    trimYield: null,
    ...values,
  };
}

const DEFAULT_SECTIONS: Record<RecipeKind, string> = { plate: "Apps", sub: "Sauces" };

export function createRecipeDraft(
  kind: RecipeKind,
  { name = "", section }: { name?: string; section?: string } = {},
): RecipeDraft {
  const isKnownSection = section !== undefined && RECIPE_SECTIONS[kind].includes(section);
  return {
    name,
    kind,
    category: isKnownSection ? section : DEFAULT_SECTIONS[kind],
    batchQuantity: "",
    batchUnit: "qt",
    portions: "1",
    menuPrice: "",
    targetFoodCostPercent: "",
    steps: "",
    ingredients: [],
  };
}

export function recipeToDraft(kitchen: Kitchen, recipe: Recipe): RecipeDraft {
  return {
    name: recipe.name,
    kind: recipe.kind,
    category: recipe.category,
    batchQuantity: String(recipe.batchQuantity),
    batchUnit: recipe.batchUnit,
    portions: String(recipe.portions),
    menuPrice: formatNumber(recipe.menuPrice),
    targetFoodCostPercent: formatNumber(recipe.targetFoodCostPercent),
    steps: recipe.steps.join("\n"),
    ingredients: recipe.ingredients.map((ingredient) =>
      createIngredientDraft({
        text: ingredientName(kitchen, ingredient),
        item: ingredient.item,
        quantity: String(ingredient.quantity),
        unit: ingredient.unit,
        trimYield: ingredient.trimYield,
      }),
    ),
  };
}

export function isBlankIngredient(ingredient: IngredientDraft): boolean {
  return ingredient.text.trim() === "" && ingredient.quantity.trim() === "";
}

/** An empty row always waits at the end, so the next ingredient can be typed right away. */
export function withBlankRowAtEnd(ingredients: IngredientDraft[]): IngredientDraft[] {
  const last = ingredients.at(-1);
  const hasBlankRow = last !== undefined && last.text.trim() === "";
  return hasBlankRow ? ingredients : [...ingredients, createIngredientDraft()];
}

/** The rows that can be costed so far, for the running total. */
export function costableIngredients(draft: RecipeDraft): RecipeIngredient[] {
  return draft.ingredients.flatMap(({ item, quantity, unit, trimYield }) => {
    const amount = parsePositiveNumber(quantity);
    return item && amount ? [{ item, quantity: amount, unit, trimYield }] : [];
  });
}

/** Why a draft can't be saved yet. The key points at the row to highlight. */
export interface DraftProblem {
  message: string;
  ingredientKey: string | null;
}

export type DraftResult = { ok: true; input: RecipeInput } | { ok: false; problem: DraftProblem };

/**
 * Turns a draft into values ready to save. The server checks everything again. This only
 * catches what needs to point at a row, or what would guess at an ingredient.
 */
export function draftToInput(
  kitchen: Kitchen,
  draft: RecipeDraft,
  recipeId: string | null,
): DraftResult {
  const ingredients: RecipeIngredient[] = [];
  for (const row of draft.ingredients) {
    if (isBlankIngredient(row)) continue;
    const result = readIngredient(kitchen, row, recipeId);
    if ("problem" in result) {
      return { ok: false, problem: { message: result.problem, ingredientKey: row.key } };
    }
    ingredients.push(result.ingredient);
  }

  const target = parseNumber(draft.targetFoodCostPercent);
  return {
    ok: true,
    input: {
      name: draft.name,
      kind: draft.kind,
      category: draft.category,
      // Plates don't show a batch size, so it can't be the reason saving fails.
      batchQuantity: draft.kind === "plate" ? 1 : (parseNumber(draft.batchQuantity) ?? 0),
      batchUnit: draft.batchUnit,
      portions: parsePositiveNumber(draft.portions) ?? 1,
      menuPrice: parsePositiveNumber(draft.menuPrice),
      targetFoodCostPercent: isValidPercent(target) ? target : null,
      steps: draft.steps
        .split("\n")
        .map((step) => step.trim())
        .filter(Boolean),
      ingredients,
    },
  };
}

function readIngredient(
  kitchen: Kitchen,
  row: IngredientDraft,
  recipeId: string | null,
): { ingredient: RecipeIngredient } | { problem: string } {
  const name = parseIngredientText(row.text).name;
  if (!name) return { problem: "Not saved yet. One amount has no ingredient." };

  if (!row.item) {
    // Close names are never linked silently: the wrong product means the wrong allergens.
    const suggestion = suggestIngredientName(kitchen, name, recipeId);
    if (suggestion) {
      return {
        problem: `Not saved yet. Is “${name}” the same as “${suggestion}”? Tap the name and choose.`,
      };
    }
  }

  const quantity = parsePositiveNumber(row.quantity);
  if (!quantity) return { problem: `Not saved yet. Enter an amount for ${name}.` };
  return {
    ingredient: {
      item: row.item ?? { type: "unpriced", name },
      quantity,
      unit: row.unit,
      trimYield: row.trimYield,
    },
  };
}
