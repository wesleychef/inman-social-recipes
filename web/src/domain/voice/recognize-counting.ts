/** Commands that count inventory: "butter 12 pounds", "two cases", "start count". */

import { formatAmount } from "../format";
import type { Kitchen, Product } from "../types";
import { findExactProduct, matchProducts } from "./match-names";
import { AMOUNT_ONLY_PATTERN, parseStockAmount, removeAmounts } from "./spoken-amounts";
import { type Command, reply, type VoiceIntent, type VoiceQuestion } from "./voice-types";

const MAX_QUESTION_OPTIONS = 4;

/** "Yes", "no" or a product name, when the app has just asked which one was meant. */
export function recognizeAnswer({ text, context, products, kitchen }: Command): VoiceIntent | null {
  const question = context.pendingQuestion;
  if (!question) return null;
  const { options } = question;

  const saidYes = /^(yes|yeah|yep|yup|yea|correct|right|sure|that one)$/.test(text);
  if (saidYes && options.length === 1) {
    return answerQuestion(kitchen, question, options[0].productId);
  }
  if (/^(no|nope|none|none of these|cancel|skip)$/.test(text)) {
    return { type: "dismissQuestion", reply: "Not counted" };
  }
  if (options.length > 1 && !/\d/.test(text)) {
    const named = findExactProduct(products, text);
    const isAnOption = options.some((option) => option.productId === named?.id);
    if (named && isAnOption) return answerQuestion(kitchen, question, named.id);
  }
  return null;
}

/** Saves the amount from the original question once the product is known. */
export function answerQuestion(
  kitchen: Kitchen,
  question: VoiceQuestion,
  productId: string,
): VoiceIntent {
  const product = kitchen.products[productId];
  return product ? countStock(product, question.spokenAmount) : reply("Not counted");
}

function countStock(product: Product, spokenAmount: string): VoiceIntent {
  const quantity = parseStockAmount(spokenAmount, product);
  if (quantity === null) return reply(`that unit doesn’t convert for ${product.name}`);
  return {
    type: "setStock",
    productId: product.id,
    quantity,
    reply: `${product.name} set to ${formatAmount(quantity, product.stockUnit)}`,
  };
}

/** While counting one by one, a bare amount belongs to the item on screen. */
export function recognizeGuidedCount({ text, context, kitchen }: Command): VoiceIntent | null {
  const { countingProductId } = context;
  if (!countingProductId) return null;

  if (/^(skip|next|pass)( it| one| item)?$/.test(text)) {
    return { type: "guidedCount", step: "next", reply: "skipped" };
  }
  if (/^(back|go back|previous|last one)$/.test(text)) {
    return { type: "guidedCount", step: "previous", reply: "went back" };
  }
  if (/^(done|finish|finished|stop|stop counting|i am done|im done)$/.test(text)) {
    return { type: "guidedCount", step: "finish", reply: "count finished" };
  }

  const amount = /^(none|zero|out|empty|we are out)$/.test(text) ? "0" : text;
  const product = kitchen.products[countingProductId];
  if (!product || !/\d/.test(amount) || !AMOUNT_ONLY_PATTERN.test(amount)) return null;
  return countStock(product, amount);
}

export function recognizeInventoryScreens({ text, context }: Command): VoiceIntent | null {
  if (
    /^(?:open |show |see )?(?:me )?(?:my )?(?:past|old|previous|closed) (?:inventory|inventorie)$/.test(
      text,
    )
  ) {
    return { type: "navigate", href: "/inventory/past", reply: "here they are" };
  }
  const openNewCount = (message: string): VoiceIntent => ({
    type: "navigate",
    href: "/inventory?new=count",
    reply: message,
  });
  if (/^(start |open )?(a )?new inventory$/.test(text)) return openNewCount("pick the date");
  if (context.screen !== "inventory") return null;

  const hasNumber = /\d/.test(text);
  if (context.inventoryView !== "current" && hasNumber) {
    return reply("open the current inventory to count");
  }
  if (
    /^(start (a |the )?count|count|start counting|take inventory|count (the )?inventory)$/.test(
      text,
    )
  ) {
    return context.hasOpenCount
      ? {
          type: "navigate",
          href: "/inventory/count",
          reply: "call out the amount for each item",
        }
      : openNewCount("start a new inventory first");
  }
  if (!context.hasOpenCount && hasNumber && /[a-z]{3}/.test(text)) {
    return openNewCount("start a new inventory first, then call out your counts");
  }
  return null;
}

const STOCK_LEAD_IN = /^(we have|we got|i have|there are|there is|set|count)\b/;
const STOCK_FILLER = /\b(and|of|on hand|in stock|left|is|are|at|have|about)\b/g;

/** "We have 12 pounds of butter". Asks first unless exactly one product has that name. */
export function recognizeStockCount({ text, context, products }: Command): VoiceIntent | null {
  const soundsLikeACount =
    STOCK_LEAD_IN.test(text) || (context.screen === "inventory" && /[a-z]{3}/.test(text));
  if (!soundsLikeACount || !/\d/.test(text)) return null;

  const amount = text.replace(STOCK_LEAD_IN, "");
  const name = removeAmounts(amount).replace(STOCK_FILLER, " ").replace(/\s+/g, " ").trim();
  const matches = matchProducts(products, name);
  if (matches.length === 0) {
    return reply(
      name ? `no product matches “${name}”` : "say the item too, such as “butter 12 pounds”",
    );
  }

  const exactProduct = findExactProduct(products, name);
  if (exactProduct) return countStock(exactProduct, amount);
  return {
    type: "ask",
    question: {
      spokenName: name,
      spokenAmount: amount,
      options: matches
        .slice(0, MAX_QUESTION_OPTIONS)
        .map((product) => ({ productId: product.id, name: product.name })),
    },
  };
}
