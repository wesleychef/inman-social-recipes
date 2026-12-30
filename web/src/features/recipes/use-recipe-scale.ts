"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { parsePositiveNumber } from "@/domain/numbers";
import { type Unit, UNITS } from "@/domain/units";

const MAX_SCALE = 10_000;

/**
 * How much the recipe on screen is scaled. It is kept in the address, so it survives going
 * into a sub recipe and back, and a link to "3x marinara" opens at 3x.
 */
export function useRecipeScale(defaultUnit: Unit) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const scale = parsePositiveNumber(searchParams.get("scale")) ?? 1;
  const unitParam = searchParams.get("unit");
  const batchUnit = unitParam && unitParam in UNITS ? (unitParam as Unit) : defaultUnit;

  const updateAddress = useCallback(
    (name: string, value: string | null) => {
      const params = new URLSearchParams(window.location.search);
      if (value === null) params.delete(name);
      else params.set(name, value);
      const query = params.size > 0 ? `?${params}` : "";
      // Replacing keeps the back button useful: it leaves the recipe instead of unscaling it.
      window.history.replaceState(null, "", `${pathname}${query}`);
    },
    [pathname],
  );

  const setScale = useCallback(
    (nextScale: number | null, nextBatchUnit?: Unit) => {
      if (nextScale === null || !(nextScale > 0) || nextScale > MAX_SCALE) return;
      updateAddress("scale", nextScale === 1 ? null : String(nextScale));
      if (nextBatchUnit) updateAddress("unit", nextBatchUnit);
    },
    [updateAddress],
  );
  const setBatchUnit = useCallback((unit: Unit) => updateAddress("unit", unit), [updateAddress]);

  return { scale, batchUnit, setScale, setBatchUnit };
}
