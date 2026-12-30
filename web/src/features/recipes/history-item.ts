/** What the trash and version lists show for each saved copy of a recipe. */

import { formatDateTime } from "@/domain/format";
import type { Recipe } from "@/domain/types";
import { historyDaysLeft, type RecipeHistoryEntry } from "@/server/repositories/recipes";

export interface HistoryItem {
  id: string;
  recipe: Recipe;
  isDeleted: boolean;
  /** "Deleted December 30, 2026 at 4:05 PM" */
  description: string;
  daysLeft: number;
}

export function toHistoryItem(entry: RecipeHistoryEntry): HistoryItem {
  const isDeleted = entry.reason === "deleted";
  const moment = formatDateTime(entry.createdAt);
  return {
    id: entry.id,
    recipe: entry.recipe,
    isDeleted,
    description: isDeleted ? `Deleted ${moment}` : `As it was before ${moment}`,
    daysLeft: historyDaysLeft(entry),
  };
}
