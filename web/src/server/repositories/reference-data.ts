/** Reads and loads the published figures: nutrition, allergens and trim yields. */

import { asc } from "drizzle-orm";

import { slugify, toWords } from "@/domain/text";
import type { NutritionFacts, TrimYield, YieldFood, YieldSource } from "@/domain/types";

import type { DatabaseSession } from "../db/client";
import { nutritionFacts, trimYields, yieldFoods } from "../db/schema";

export async function fetchNutritionFacts(session: DatabaseSession): Promise<NutritionFacts[]> {
  return session.select().from(nutritionFacts);
}

export async function fetchYieldFoods(session: DatabaseSession): Promise<YieldFood[]> {
  const foodRows = await session.select().from(yieldFoods).orderBy(asc(yieldFoods.sortOrder));
  const yieldRows = await session.select().from(trimYields).orderBy(asc(trimYields.sortOrder));

  const yieldsByFood = Map.groupBy(yieldRows, (row) => row.foodName);
  return foodRows.map(({ name, keywords }) => ({
    name,
    keywords: keywords.map(toWords),
    yields: (yieldsByFood.get(name) ?? []).map(
      ({ sortOrder: _sortOrder, ...trimYield }): TrimYield => trimYield,
    ),
  }));
}

/** The shape of `database/reference-data/trim-yields.json`. */
export interface YieldFoodFile {
  food: string;
  keywords: string[];
  yields: { name: string; percent: number; source: YieldSource }[];
}

/** Recipes point at yields by this id, so it has to stay the same every time it is loaded. */
function trimYieldId(food: string, yieldName: string): string {
  return `${slugify(food)}:${slugify(yieldName)}`;
}

/** Adds or updates trim yields. Safe to run again after editing the file. */
export async function loadYieldFoods(
  session: DatabaseSession,
  foods: YieldFoodFile[],
): Promise<void> {
  for (const [foodOrder, { food, keywords, yields }] of foods.entries()) {
    const foodRow = { name: food, keywords, sortOrder: foodOrder };
    await session
      .insert(yieldFoods)
      .values(foodRow)
      .onConflictDoUpdate({ target: yieldFoods.name, set: foodRow });

    for (const [yieldOrder, trimYield] of yields.entries()) {
      const yieldRow = {
        ...trimYield,
        id: trimYieldId(food, trimYield.name),
        foodName: food,
        sortOrder: yieldOrder,
      };
      await session
        .insert(trimYields)
        .values(yieldRow)
        .onConflictDoUpdate({ target: trimYields.id, set: yieldRow });
    }
  }
}

/** Adds or updates nutrition and allergen facts. Safe to run again after editing the file. */
export async function loadNutritionFacts(
  session: DatabaseSession,
  facts: NutritionFacts[],
): Promise<void> {
  for (const row of facts) {
    await session
      .insert(nutritionFacts)
      .values(row)
      .onConflictDoUpdate({ target: nutritionFacts.productId, set: row });
  }
}
