/** The shapes shared by everything that understands spoken and typed commands. */

import type { Kitchen, Product, Recipe, TrimYieldChoice } from "../types";
import type { Unit } from "../units";

/** Asked when a spoken name could be more than one product, or isn't an exact match. */
export interface VoiceQuestion {
  spokenName: string;
  /** The amount that was said, kept until we know which product it is for. */
  spokenAmount: string;
  options: { productId: string; name: string }[];
}

/** What is on screen, because the same words mean different things in different places. */
export interface VoiceContext {
  screen: "recipes" | "nutrition" | "inventory" | "order";
  openRecipeId: string | null;
  inventoryView: "current" | "past" | "sizes";
  /** The item on screen while counting one by one. */
  countingProductId: string | null;
  pendingQuestion: VoiceQuestion | null;
}

/** The context plus what only the server knows. */
export interface FullVoiceContext extends VoiceContext {
  isCookView: boolean;
  hasOpenCount: boolean;
}

export type VoiceIntent =
  | { type: "reply"; reply: string }
  | { type: "navigate"; href: string; reply: string }
  | { type: "undo" }
  | { type: "ask"; question: VoiceQuestion }
  | { type: "dismissQuestion"; reply: string }
  | { type: "setStock"; productId: string; quantity: number; reply: string }
  | { type: "guidedCount"; step: "next" | "previous" | "finish"; reply: string }
  | { type: "scaleRecipe"; scale: number; batchUnit?: Unit; reply: string }
  | {
      type: "setTrimYield";
      ingredientIndex: number;
      choice: TrimYieldChoice | null;
      reply: string;
    }
  | { type: "openYieldPicker"; ingredientIndex: number; reply: string };

/** One thing that was said, with everything needed to understand it. */
export interface Command {
  text: string;
  kitchen: Kitchen;
  context: FullVoiceContext;
  products: Product[];
  openRecipe: Recipe | null;
}

/** Understands one kind of command. Null means the words aren't meant for it. */
export type Recognizer = (command: Command) => VoiceIntent | null;

export function reply(text: string): VoiceIntent {
  return { type: "reply", reply: text };
}
