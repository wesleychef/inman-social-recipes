/**
 * Turns something said or typed into what the app should do.
 *
 * Nothing here changes data. It returns intents, and `features/voice/actions.ts` carries
 * them out. Each `recognize…` function handles one kind of command and returns null when
 * the words aren't meant for it.
 */

import { sortByName } from "../products";
import type { Kitchen, Product } from "../types";
import { matchProducts } from "./match-names";
import {
  recognizeAnswer,
  recognizeGuidedCount,
  recognizeInventoryScreens,
  recognizeStockCount,
} from "./recognize-counting";
import {
  recognizeIngredientName,
  recognizeOpenRecipe,
  recognizeProductName,
  recognizeRecipeName,
  recognizeTrimYield,
} from "./recognize-names";
import {
  recognizeRecipeSection,
  recognizeScreenName,
  recognizeUndo,
  refuseManagerCommandsInCookView,
} from "./recognize-navigation";
import {
  recognizeBatchSize,
  recognizeIngredientAmount,
  recognizePlateCount,
  recognizeScale,
} from "./recognize-scaling";
import { normalizeSpeech, removeAmounts } from "./spoken-amounts";
import {
  type FullVoiceContext,
  type Recognizer,
  reply,
  type VoiceContext,
  type VoiceIntent,
} from "./voice-types";

/** Tried from top to bottom. The order matters: "12" means something else while counting. */
const RECOGNIZERS: Recognizer[] = [
  recognizeAnswer,
  refuseManagerCommandsInCookView,
  recognizeScreenName,
  recognizeRecipeSection,
  recognizeUndo,
  recognizeGuidedCount,
  recognizeInventoryScreens,
  recognizeStockCount,
  recognizeScale,
  recognizePlateCount,
  recognizeBatchSize,
  recognizeIngredientAmount,
  recognizeOpenRecipe,
  recognizeTrimYield,
  recognizeIngredientName,
  recognizeRecipeName,
  recognizeProductName,
];

/** Understands one utterance. Several items can be counted in one breath. */
export function interpretCommand(
  kitchen: Kitchen,
  transcript: string,
  context: FullVoiceContext,
): VoiceIntent[] {
  const products = sortByName(Object.values(kitchen.products));
  const openRecipe = context.openRecipeId ? (kitchen.recipes[context.openRecipeId] ?? null) : null;
  const interpret = (speech: string): VoiceIntent => {
    const command = { text: normalizeSpeech(speech), kitchen, context, products, openRecipe };
    for (const recognize of RECOGNIZERS) {
      const intent = recognize(command);
      if (intent) return intent;
    }
    return reply("I didn’t catch a command there");
  };

  const countedItems = splitCountedItems(transcript, products, context);
  return (countedItems ?? [transcript]).map(interpret);
}

/** "Butter 12 pounds, eggs 3 cases" is two counts. Null when it isn't a list like that. */
function splitCountedItems(
  transcript: string,
  products: Product[],
  context: VoiceContext,
): string[] | null {
  if (context.screen !== "inventory" || context.countingProductId) return null;
  const parts = transcript
    .split(/[,;]|\band\b/i)
    .map((part) => part.trim())
    .filter(Boolean);
  const isListOfCounts = parts.every((part) => {
    const text = normalizeSpeech(part);
    return /\d/.test(text) && matchProducts(products, removeAmounts(text)).length > 0;
  });
  return parts.length > 1 && isListOfCounts ? parts : null;
}
