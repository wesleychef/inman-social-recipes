/** Commands that scale the open recipe: "double it", "make 40 plates", "use 3 pounds of butter". */

import { formatNumber } from "../format";
import { parseNumber } from "../numbers";
import { ingredientName, isPlate } from "../recipes";
import { convertQuantity, type Unit, unitFamily, unitLabel } from "../units";
import { findIngredientIndex } from "./match-names";
import { NUMBER_PATTERN, SPOKEN_UNITS, unitWordPattern } from "./spoken-amounts";
import { type Command, reply, type VoiceIntent } from "./voice-types";

const NUMBER = `(${NUMBER_PATTERN})`;
const UNIT = `(${unitWordPattern()})`;
const MAX_SCALE = 10_000;
const SCALE_WORDS: Record<string, number> = {
  double: 2,
  triple: 3,
  quadruple: 4,
  reset: 1,
  original: 1,
};

function scaleTo(scale: number, message: string, batchUnit?: Unit): VoiceIntent {
  const isUsable = Number.isFinite(scale) && scale > 0 && scale <= MAX_SCALE;
  return isUsable
    ? { type: "scaleRecipe", scale, batchUnit, reply: message }
    : reply("that scale won’t work");
}

/** "Double it", "3x", "scale by 1.5" */
export function recognizeScale({ text, openRecipe }: Command): VoiceIntent | null {
  const word = text.match(/^(double|triple|quadruple|reset|original)\b/)?.[1];
  const number =
    text.match(new RegExp(`${NUMBER} ?(?:x|time)\\b`))?.[1] ??
    text.match(
      new RegExp(`^(?:scale|make it|multiply)(?: this| it| recipe)*(?: by| to)? ${NUMBER}$`),
    )?.[1];
  if (!word && !number) return null;
  if (!openRecipe) return reply("open a recipe first");

  const scale = word ? SCALE_WORDS[word] : (parseNumber(number) ?? 0);
  return scaleTo(scale, `scaled to ${formatNumber(scale)}×`);
}

/** "Make 40 plates" */
export function recognizePlateCount({ text, openRecipe }: Command): VoiceIntent | null {
  const match = text.match(
    new RegExp(
      `^(?:make|scale to|yield|i need|cook|for)?(?: this)?(?: for)? ?${NUMBER} (?:portion|serving|people|cover|guest|plate)$`,
    ),
  );
  if (!openRecipe || !match) return null;
  if (!isPlate(openRecipe)) {
    return reply("sub recipes scale by batch size, such as “make 2 quarts”");
  }
  const plates = parseNumber(match[1]) ?? 0;
  return scaleTo(plates / (openRecipe.portions || 1), `${match[1]} plates`);
}

/** "Make 2 quarts" */
export function recognizeBatchSize({ text, openRecipe }: Command): VoiceIntent | null {
  const match = text.match(new RegExp(`^(?:make |scale to |yield |i need )?${NUMBER} ${UNIT}$`));
  if (!openRecipe || !match) return null;

  const unit = SPOKEN_UNITS[match[2]];
  const quantity = convertQuantity(parseNumber(match[1]) ?? 0, unit, openRecipe.batchUnit);
  if (quantity === null) {
    return reply(`this recipe’s yield is measured in ${unitLabel(openRecipe.batchUnit)}`);
  }
  const isSameFamily = unitFamily(unit) === unitFamily(openRecipe.batchUnit);
  return scaleTo(
    quantity / openRecipe.batchQuantity,
    `batch set to ${match[1]} ${unitLabel(unit)}`,
    isSameFamily ? unit : undefined,
  );
}

/** "Use 3 pounds of butter": scales everything to fit what's on hand. */
export function recognizeIngredientAmount({
  text,
  kitchen,
  openRecipe,
}: Command): VoiceIntent | null {
  const match = text.match(
    new RegExp(`^(?:use |i have |with |scale to )?${NUMBER} ${UNIT} (?:of )?(.+)$`),
  );
  if (!openRecipe || !match) return null;

  const [, numberText, unitWord, spokenName] = match;
  const index = findIngredientIndex(kitchen, openRecipe, spokenName);
  if (index === null) return reply("that isn’t in this recipe");

  const ingredient = openRecipe.ingredients[index];
  const { item } = ingredient;
  const weights = item.type === "product" ? kitchen.products[item.productId] : undefined;
  const unit = SPOKEN_UNITS[unitWord];
  const quantity = convertQuantity(parseNumber(numberText) ?? 0, unit, ingredient.unit, weights);
  if (quantity === null) return reply("that unit doesn’t convert here");

  const name = ingredientName(kitchen, ingredient);
  return scaleTo(
    quantity / ingredient.quantity,
    `scaled to ${numberText} ${unitLabel(unit)} of ${name}`,
  );
}
