/**
 * Loads the reference data: trim yields, nutrition and allergens. Safe to run again.
 * With `--demo`, also adds the invented kitchen from `database/demo-kitchen.ts`.
 */

import "./load-env";

import { demoProducts, demoRecipes, demoTargetFoodCostPercent } from "../database/demo-kitchen";
import { db, pool } from "@/server/db/client";
import { writeProduct } from "@/server/repositories/products";
import { writeRecipes } from "@/server/repositories/recipes";
import { loadNutritionFacts, loadYieldFoods } from "@/server/repositories/reference-data";
import { saveTargetFoodCost } from "@/server/repositories/settings";

import {
  readNutritionFacts,
  readProductSizes,
  readYieldFoods,
  withKnownSize,
} from "./reference-files";

async function seedReferenceData(): Promise<void> {
  const yieldFoods = await readYieldFoods();
  const nutritionFacts = await readNutritionFacts();
  await db.transaction(async (transaction) => {
    await loadYieldFoods(transaction, yieldFoods);
    await loadNutritionFacts(transaction, nutritionFacts);
  });
  console.log("Loaded trim yields, nutrition and allergens.");
}

async function seedDemoKitchen(): Promise<void> {
  const knownSizes = await readProductSizes();
  await db.transaction(async (transaction) => {
    for (const product of demoProducts) {
      await writeProduct(transaction, withKnownSize(product, knownSizes));
    }
    await writeRecipes(transaction, demoRecipes);
    await saveTargetFoodCost(transaction, demoTargetFoodCostPercent);
  });
  console.log(
    `Added ${demoProducts.length} sample products and ${demoRecipes.length} sample recipes.`,
  );
}

try {
  await seedReferenceData();
  if (process.argv.includes("--demo")) await seedDemoKitchen();
} finally {
  await pool.end();
}
