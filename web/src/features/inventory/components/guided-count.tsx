"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useEffectEvent, useState } from "react";
import { toast } from "sonner";

import { Note } from "@/components/shared/lists";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatAmount, formatCount } from "@/domain/format";
import { findCostingOffer } from "@/domain/products";
import type { Product } from "@/domain/types";
import { unitLabel } from "@/domain/units";
import { normalizeSpeech, parseStockAmount } from "@/domain/voice/spoken-amounts";
import { useVoice, useVoicePage } from "@/features/voice/voice-context";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { recordStock, undoRecordStock } from "../count-actions";

interface GuidedCountProps {
  /** Every product, in the order they are walked through. */
  products: Product[];
  /** What the open inventory has saved so far, by product id. Stays up to date. */
  countedAmounts: Record<string, number>;
}

/** Walks through the items that are left to count. */
export function GuidedCount({ products, countedAmounts }: GuidedCountProps) {
  // Decided once. If items dropped out as they were counted, "Item 5 of 40" and the Back
  // button would stop making sense.
  const [itemsToCount] = useState(() =>
    products.filter(({ id }) => countedAmounts[id] === undefined),
  );
  return itemsToCount.length > 0 ? (
    <CountOneByOne products={itemsToCount} countedAmounts={countedAmounts} />
  ) : (
    <Note>Everything is counted. Close the inventory to lock it in.</Note>
  );
}

/** Counts one item at a time, by typing or by voice, moving on after each amount. */
function CountOneByOne({ products, countedAmounts }: GuidedCountProps) {
  const router = useRouter();
  const { run, isPending: isSaving } = useKitchenAction();
  const { isListening, isRunningCommand, toggleMicrophone } = useVoice();

  const [index, setIndex] = useState(0);
  const [text, setText] = useState("");
  const [isFinished, setIsFinished] = useState(false);
  const product = products[index];

  // Amounts save in the background, so the last ones may still be on their way.
  const isReadyToLeave = isFinished && !isSaving && !isRunningCommand;
  const leave = useEffectEvent(() => {
    const savedCount = products.filter(({ id }) => countedAmounts[id] !== undefined).length;
    toast(`Count finished, ${formatCount(savedCount, "item")} saved`);
    router.push("/inventory");
  });
  useEffect(() => {
    if (isReadyToLeave) leave();
  }, [isReadyToLeave]);

  const move = (step: "next" | "previous" | "finish") => {
    setText("");
    const nextIndex = step === "next" ? index + 1 : index - 1;
    if (step === "finish" || nextIndex >= products.length) setIsFinished(true);
    else setIndex(Math.max(0, nextIndex));
  };
  useVoicePage({ countingProductId: product.id, moveGuidedCount: move });

  const save = (event: FormEvent) => {
    event.preventDefault();
    const speech = normalizeSpeech(text);
    if (!/\d/.test(speech)) {
      toast.error("Enter an amount");
      return;
    }
    const quantity = parseStockAmount(speech, product);
    if (quantity === null) {
      toast.error("That unit doesn’t convert for this item");
      return;
    }
    run(() => recordStock(product.id, quantity), {
      undo: ({ previous }) => undoRecordStock(product.id, previous),
    });
    move("next");
  };

  const counted = countedAmounts[product.id];
  const packSize = findCostingOffer(product)?.stockUnitsPerPack;
  return (
    <section
      aria-label="Count items one by one"
      className="flex flex-col gap-3 rounded-xl bg-card p-4"
    >
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        Item {index + 1} of {products.length}, {product.category}
        <Button variant="link" className="text-link" onClick={() => move("finish")}>
          Done
        </Button>
      </div>
      <div>
        <h2 className="text-lg font-semibold">{product.name}</h2>
        <p className="text-xs text-muted-foreground">
          {counted === undefined ? "Last known" : "Counted"}{" "}
          {formatAmount(counted ?? product.quantityOnHand, product.stockUnit)}
          {packSize && packSize !== 1
            ? `. One case is ${formatAmount(packSize, product.stockUnit)}`
            : ""}
        </p>
      </div>
      <form onSubmit={save} className="flex items-center gap-2.5">
        <Input
          // A new item gets a fresh box with the cursor already in it.
          key={product.id}
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label={`Amount of ${product.name}`}
          placeholder="12, or 2 cases"
          autoComplete="off"
          className="text-base font-semibold"
        />
        {unitLabel(product.stockUnit)}
        <Button disabled={isFinished}>{isFinished ? "Saving…" : "Save"}</Button>
      </form>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={index === 0} onClick={() => move("previous")}>
          Back
        </Button>
        <Button variant="secondary" onClick={() => move("next")}>
          Skip
        </Button>
        <Button variant="secondary" onClick={toggleMicrophone}>
          {isListening ? "Stop listening" : "Count by voice"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Say an amount and it moves to the next item. “Skip”, “back” and “done” work too.
      </p>
    </section>
  );
}
