/** Reads and writes the kitchen's settings, which live in a single row. */

import { DEFAULT_PRICE_ALERT_LIMITS } from "@/domain/price-alerts";
import type { KitchenSettings, PriceAlertLimits } from "@/domain/types";

import type { DatabaseSession } from "../db/client";
import { kitchenSettings, SETTINGS_ROW_ID } from "../db/schema";

type SettingsRow = typeof kitchenSettings.$inferSelect;

export async function fetchSettings(session: DatabaseSession): Promise<KitchenSettings> {
  const [row] = await session.select().from(kitchenSettings);
  if (!row) {
    return { targetFoodCostPercent: null, priceAlertLimits: DEFAULT_PRICE_ALERT_LIMITS };
  }
  return {
    targetFoodCostPercent: row.targetFoodCostPercent,
    priceAlertLimits: {
      changePercent: row.alertChangePercent,
      expensiveChangePercent: row.alertExpensiveChangePercent,
      expensivePackPrice: row.alertExpensivePackPrice,
      expensivePricePerPound: row.alertExpensivePricePerPound,
    },
  };
}

async function updateSettings(
  session: DatabaseSession,
  values: Partial<Omit<SettingsRow, "id">>,
): Promise<void> {
  await session
    .insert(kitchenSettings)
    .values({ id: SETTINGS_ROW_ID, ...values })
    .onConflictDoUpdate({ target: kitchenSettings.id, set: values });
}

export async function saveTargetFoodCost(
  session: DatabaseSession,
  targetFoodCostPercent: number | null,
): Promise<void> {
  await updateSettings(session, { targetFoodCostPercent });
}

export async function savePriceAlertLimits(
  session: DatabaseSession,
  limits: PriceAlertLimits,
): Promise<void> {
  await updateSettings(session, {
    alertChangePercent: limits.changePercent,
    alertExpensiveChangePercent: limits.expensiveChangePercent,
    alertExpensivePackPrice: limits.expensivePackPrice,
    alertExpensivePricePerPound: limits.expensivePricePerPound,
  });
}
