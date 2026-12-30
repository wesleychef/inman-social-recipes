"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { NumberInput } from "@/components/shared/number-input";
import { Button } from "@/components/ui/button";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { setOrderPacks } from "../actions";

/** Waits this long after the last tap, so five quick taps are saved once. */
const SAVE_DELAY_IN_MS = 450;

interface PackStepperProps {
  productId: string;
  productName: string;
  packs: number;
}

/** Sets how many packs to order. The number changes at once and is saved a moment later. */
export function PackStepper({ productId, productName, packs }: PackStepperProps) {
  const { run } = useKitchenAction();
  /** What was tapped or typed but isn't saved yet. Null means the saved number is showing. */
  const [unsavedPacks, setUnsavedPacks] = useState<number | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownPacks = unsavedPacks ?? packs;

  // Leaving the page saves right away instead of losing the last few taps.
  const unsavedRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (unsavedRef.current !== null) void setOrderPacks({ [productId]: unsavedRef.current });
    },
    [productId],
  );

  const change = (next: number) => {
    const nextPacks = Math.max(0, Math.round(next));
    setUnsavedPacks(nextPacks);
    unsavedRef.current = nextPacks;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      unsavedRef.current = null;
      const showSavedNumber = () =>
        // A tap made while saving stays on screen until its own save finishes.
        setUnsavedPacks((current) => (current === nextPacks ? null : current));
      run(() => setOrderPacks({ [productId]: nextPacks }), {
        onSuccess: showSavedNumber,
      });
    }, SAVE_DELAY_IN_MS);
  };

  return (
    <div className="grid grid-cols-[34px_1fr_34px] gap-0.5">
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label={`One less ${productName}`}
        onClick={() => change(shownPacks - 1)}
      >
        <Minus />
      </Button>
      <NumberInput
        inputMode="numeric"
        aria-label={`Packs of ${productName}`}
        value={shownPacks}
        onCommit={(value) => change(value ?? 0)}
        className="h-8 border-transparent bg-secondary px-0 text-center shadow-none"
      />
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label={`One more ${productName}`}
        onClick={() => change(shownPacks + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}
