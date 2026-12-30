/**
 * The guest allergy check, driven by the address: /nutrition?allergies=Milk,garlic
 * That way a server can send the exact list to someone, and going back works.
 */

import {
  type AllergyReason,
  checkRecipeForGuest,
  type GuestAllergy,
  guestAllergyLabel,
  type GuestCheck,
  readGuestAllergy,
  readGuestAllergyAsTyped,
  suggestGuestAllergies,
} from "@/domain/guest-allergies";
import { ALLERGEN_LABELS } from "@/domain/nutrition";
import { sortByName } from "@/domain/products";
import { isPlate, isServedOnMenu } from "@/domain/recipes";
import { ALLERGENS, type Kitchen } from "@/domain/types";

/** Marks a food to look for by name even though the kitchen doesn't know it. */
const AS_TYPED_PREFIX = "~";

export function parseAllergyParam(value: string | string[] | undefined): string[] {
  if (typeof value !== "string") return [];
  return [...new Set(value.split(",").map((entry) => entry.trim()))].filter(Boolean);
}

export function allergiesHref(entries: string[]): string {
  if (entries.length === 0) return "/nutrition";
  return `/nutrition?${new URLSearchParams({ allergies: entries.join(",") })}`;
}

export function asTypedEntry(food: string): string {
  return `${AS_TYPED_PREFIX}${food}`;
}

export interface AllergyChip {
  entry: string;
  label: string;
  isOn: boolean;
}

export interface DishResult {
  recipeId: string;
  name: string;
  category: string;
  reasons: AllergyReason[];
}

export interface GuestAllergyResults {
  /** The nine common allergens, then anything else that was typed. */
  chips: AllergyChip[];
  unknownFood: { food: string; suggestions: string[] } | null;
  /** Null until there is something to check, or while a food isn't understood. */
  dishes: Record<GuestCheck["status"], DishResult[]> | null;
  servedCount: number;
  plateCount: number;
}

/** Runs the check for every dish on the menu. */
export function runGuestAllergyCheck(kitchen: Kitchen, entries: string[]): GuestAllergyResults {
  const understood: { entry: string; allergy: GuestAllergy }[] = [];
  let unknownFood: string | null = null;
  for (const entry of entries) {
    const allergy = entry.startsWith(AS_TYPED_PREFIX)
      ? readGuestAllergyAsTyped(entry.slice(AS_TYPED_PREFIX.length))
      : readGuestAllergy(kitchen, entry);
    if (allergy) understood.push({ entry, allergy });
    else unknownFood ??= entry;
  }

  const plates = sortByName(Object.values(kitchen.recipes)).filter(isPlate);
  const served = plates.filter(isServedOnMenu);
  const canCheck = understood.length > 0 && unknownFood === null;

  return {
    chips: buildChips(understood),
    unknownFood:
      unknownFood === null
        ? null
        : { food: unknownFood, suggestions: suggestGuestAllergies(kitchen, unknownFood) },
    dishes: canCheck
      ? checkDishes(
          kitchen,
          served,
          understood.map(({ allergy }) => allergy),
        )
      : null,
    servedCount: served.length,
    plateCount: plates.length,
  };
}

function buildChips(understood: { entry: string; allergy: GuestAllergy }[]): AllergyChip[] {
  const commonLabels = ALLERGENS.map((allergen) => ALLERGEN_LABELS[allergen]);
  const common = commonLabels.map((label) => ({
    entry: understood.find(({ allergy }) => allergy.label === label)?.entry ?? label,
    label,
    isOn: understood.some(({ allergy }) => allergy.label === label),
  }));
  const others = understood
    .filter(({ allergy }) => !commonLabels.includes(allergy.label))
    .map(({ entry, allergy }) => ({ entry, label: guestAllergyLabel(allergy), isOn: true }));
  return [...common, ...others];
}

function checkDishes(
  kitchen: Kitchen,
  served: Kitchen["recipes"][string][],
  allergies: GuestAllergy[],
): Record<GuestCheck["status"], DishResult[]> {
  const dishes: Record<GuestCheck["status"], DishResult[]> = {
    canEat: [],
    checkFirst: [],
    cannotEat: [],
  };
  for (const recipe of served) {
    const { status, blockedBy, toCheck } = checkRecipeForGuest(kitchen, recipe, allergies);
    dishes[status].push({
      recipeId: recipe.id,
      name: recipe.name,
      category: recipe.category,
      reasons: status === "cannotEat" ? blockedBy : toCheck,
    });
  }
  return dishes;
}
