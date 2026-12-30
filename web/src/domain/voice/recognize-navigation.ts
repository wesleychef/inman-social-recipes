/** Commands that move around the app: "show my order", "show vinaigrettes", "undo". */

import { RECIPE_SECTIONS } from "../recipes";
import { toWords } from "../text";
import type { RecipeKind } from "../types";
import { type Command, reply, type VoiceIntent } from "./voice-types";

export function refuseManagerCommandsInCookView({ text, context }: Command): VoiceIntent | null {
  if (!context.isCookView) return null;
  const isManagerTopic = /inventory|inventorie|stock|order|alert|count|price|undo/.test(text);
  const isRecipeCommand =
    /open|show|see|find|go to|double|triple|halve|half|quadruple|make|scale|reset|time|batch|portion|plate|serving|yield|\b\d*x\b|^\d/.test(
      text,
    );
  if (!isManagerTopic && isRecipeCommand) return null;
  return reply("cooks can open, search and scale recipes");
}

const SCREEN_LINKS: Record<string, string> = {
  recipe: "/recipes",
  nutrition: "/nutrition",
  allergen: "/nutrition",
  inventory: "/inventory",
  stock: "/inventory",
  order: "/order",
  alert: "/order?view=alerts",
  "price alert": "/order?view=alerts",
};

export function recognizeScreenName({ text }: Command): VoiceIntent | null {
  const match = text.match(
    /^(?:(?:go to|open|show|see)(?: me)?(?: my| the)? )?(recipe|nutrition|allergen|inventory|stock|order|price alert|alert)(?: guide| list)?$/,
  );
  return match && { type: "navigate", href: SCREEN_LINKS[match[1]], reply: "here it is" };
}

const PLATE_SECTION_WORDS =
  "plate|inman recipe|pizza|app|salad|soup|pasta|main|brunch|dessert".split("|");
const SUB_SECTION_WORDS =
  "sub ?recipe|vinaigrette|sauce|side|bread|garnish|garnishe|protein|pastry".split("|");
const SECTION_PATTERN = new RegExp(
  `^(?:(?:go to|open|show|see)(?: me)?(?: all)?(?: my| the)? )?(?:built )?(${[
    ...PLATE_SECTION_WORDS,
    ...SUB_SECTION_WORDS,
  ].join("|")})$`,
);

export function recognizeRecipeSection({ text }: Command): VoiceIntent | null {
  const match = text.match(SECTION_PATTERN);
  if (!match) return null;

  const spokenSection = match[1] === "garnishe" ? "garnish" : match[1];
  const kind: RecipeKind = PLATE_SECTION_WORDS.includes(spokenSection) ? "plate" : "sub";
  const section = RECIPE_SECTIONS[kind].find((name) =>
    toWords(name).some((word) => word.startsWith(spokenSection)),
  );
  const params = new URLSearchParams({ kind, ...(section && { section }) });
  return { type: "navigate", href: `/recipes?${params}`, reply: "here they are" };
}

export function recognizeUndo({ text }: Command): VoiceIntent | null {
  return /^undo\b/.test(text) ? { type: "undo" } : null;
}
