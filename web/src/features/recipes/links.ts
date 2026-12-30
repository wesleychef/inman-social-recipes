/** Addresses for the recipe screens, in one place so a change only has to happen here. */

import type { RecipeKind } from "@/domain/types";

/** Shows every recipe of a kind instead of one section. */
export const ALL_SECTIONS = "all";

export function recipeListHref(kind: RecipeKind, section?: string): string {
  const params = new URLSearchParams({ kind, ...(section && { section }) });
  return `/recipes?${params}`;
}

export function recipeHref(
  recipeId: string,
  { scale, from }: { scale?: number; from?: string } = {},
): string {
  const params = new URLSearchParams();
  if (scale && scale !== 1) params.set("scale", String(scale));
  if (from) params.set("from", from);
  return `/recipes/${recipeId}${params.size > 0 ? `?${params}` : ""}`;
}

export function editRecipeHref(recipeId: string, ingredientIndex?: number): string {
  const query = ingredientIndex === undefined ? "" : `?ingredient=${ingredientIndex}`;
  return `/recipes/${recipeId}/edit${query}`;
}

export function newRecipeHref(kind: RecipeKind, section?: string): string {
  const params = new URLSearchParams({ kind, ...(section && { section }) });
  return `/recipes/new?${params}`;
}

/** Reads a recipe kind from an address, where anything could have been typed. */
export function parseRecipeKind(value: string | string[] | undefined): RecipeKind {
  return value === "sub" ? "sub" : "plate";
}
