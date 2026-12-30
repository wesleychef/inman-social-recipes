"use server";

/** Understands a spoken or typed command and carries out the parts that change data. */

import { isCookView } from "@/server/access";
import { interpretCommand } from "@/domain/voice/interpret-command";
import { answerQuestion } from "@/domain/voice/recognize-counting";
import type { VoiceContext, VoiceIntent, VoiceQuestion } from "@/domain/voice/voice-types";
import type { Kitchen } from "@/domain/types";
import { type PreviousStock, recordStock } from "@/features/inventory/count-actions";
import { setIngredientYield } from "@/features/recipes/actions";
import type { ActionResult } from "@/lib/action-result";
import { db } from "@/server/db/client";
import { getKitchen } from "@/server/kitchen";
import { fetchOpenCount } from "@/server/repositories/inventory-counts";

/** What the browser still has to do after the server has done its part. */
export interface VoiceResponse {
  reply: string;
  navigateTo?: string;
  /** Questions to ask, one after another. */
  questions: VoiceQuestion[];
  /** Left for the page that is open: scaling, moving through a count, opening a dialog. */
  pageIntents: PageIntent[];
  /** Counts that were saved, so "undo" can put them back. */
  savedStock: { productId: string; previous: PreviousStock }[];
}

export type PageIntent = Extract<
  VoiceIntent,
  { type: "undo" | "scaleRecipe" | "guidedCount" | "openYieldPicker" }
>;

export async function runVoiceCommand(
  transcript: string,
  context: VoiceContext,
): Promise<VoiceResponse> {
  const kitchen = await getKitchen();
  const intents = interpretCommand(kitchen, transcript, {
    ...context,
    isCookView: await isCookView(),
    hasOpenCount: (await fetchOpenCount(db)) !== null,
  });
  return carryOut(kitchen, intents, context);
}

/** Saves the amount from a question once the person taps the product they meant. */
export async function answerVoiceQuestion(
  question: VoiceQuestion,
  productId: string,
  context: VoiceContext,
): Promise<VoiceResponse> {
  const kitchen = await getKitchen();
  return carryOut(kitchen, [answerQuestion(kitchen, question, productId)], context);
}

async function carryOut(
  kitchen: Kitchen,
  intents: VoiceIntent[],
  context: VoiceContext,
): Promise<VoiceResponse> {
  const response: VoiceResponse = { reply: "", questions: [], pageIntents: [], savedStock: [] };

  for (const intent of intents) {
    switch (intent.type) {
      case "reply":
      case "dismissQuestion":
        response.reply = intent.reply;
        break;
      case "navigate":
        response.reply = intent.reply;
        response.navigateTo = intent.href;
        break;
      case "ask":
        response.questions.push(intent.question);
        break;
      case "setStock": {
        const result = await recordStock(intent.productId, intent.quantity);
        response.reply = replyOrError(result, intent.reply);
        if (result.ok) {
          response.savedStock.push({
            productId: intent.productId,
            previous: result.data.previous,
          });
        }
        break;
      }
      case "setTrimYield": {
        if (!context.openRecipeId) break;
        const { openRecipeId } = context;
        const result = await setIngredientYield(
          openRecipeId,
          intent.ingredientIndex,
          intent.choice,
        );
        response.reply = replyOrError(result, intent.reply);
        break;
      }
      case "undo":
        response.pageIntents.push(intent);
        break;
      case "scaleRecipe":
      case "guidedCount":
      case "openYieldPicker":
        response.reply = intent.reply;
        response.pageIntents.push(intent);
        break;
    }
  }

  if (intents.length > 1) response.reply = `${intents.length} items heard`;
  return response;
}

function replyOrError(result: ActionResult<unknown>, reply: string): string {
  return result.ok ? reply : result.error;
}
