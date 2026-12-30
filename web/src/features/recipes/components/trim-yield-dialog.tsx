"use client";

import { type FormEvent, useState } from "react";

import { FormError, LabeledField } from "@/components/shared/form-fields";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/domain/format";
import { parseNumber } from "@/domain/numbers";
import type { PricedItem } from "@/domain/recipe-costing";
import {
  customYieldChoice,
  findYieldsForProduct,
  isValidYieldPercent,
  resolveTrimYield,
  searchYields,
  YIELD_SOURCE_LABELS,
} from "@/domain/trim-yields";
import type { Kitchen, TrimYieldChoice } from "@/domain/types";
import { cn } from "@/lib/utils";

interface TrimYieldDialogProps {
  kitchen: Pick<Kitchen, "trimYields" | "yieldFoods">;
  product: PricedItem;
  value: TrimYieldChoice | null;
  /** What each choice would cost, such as "$14.20 / lb". */
  describeCost: (percent: number) => string;
  onSelect: (choice: TrimYieldChoice | null) => void;
  onClose: () => void;
}

/** Picks how much of a product is left after trimming, from the list or typed in. */
export function TrimYieldDialog({
  kitchen,
  product,
  value,
  describeCost,
  onSelect,
  onClose,
}: TrimYieldDialogProps) {
  const [search, setSearch] = useState("");
  const suggested = findYieldsForProduct(product, kitchen.yieldFoods);
  const options = searchYields(search, suggested, kitchen.yieldFoods);
  const selectedId = value?.type === "standard" ? value.trimYieldId : null;

  const select = (choice: TrimYieldChoice | null) => {
    onSelect(choice);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Yield</DialogTitle>
          <DialogDescription>{product.name}</DialogDescription>
        </DialogHeader>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search yields"
          className="bg-secondary"
        />
        <div className="max-h-[45dvh] divide-y overflow-y-auto rounded-xl bg-muted">
          <YieldOption
            name="As purchased"
            detail="No trim"
            percent={100}
            cost=""
            isSelected={value === null}
            onSelect={() => select(null)}
          />
          {options.map((option) => (
            <YieldOption
              key={option.id}
              name={option.name}
              detail={`${option.foodName} · ${YIELD_SOURCE_LABELS[option.source]}`}
              percent={option.percent}
              cost={describeCost(option.percent)}
              isSelected={option.id === selectedId}
              onSelect={() => select({ type: "standard", trimYieldId: option.id })}
            />
          ))}
        </div>
        <CustomYieldForm
          initialPercent={resolveTrimYield(kitchen.trimYields, value)?.percent ?? null}
          onSubmit={(percent) => select(customYieldChoice(percent))}
        />
      </DialogContent>
    </Dialog>
  );
}

interface YieldOptionProps {
  name: string;
  detail: string;
  percent: number;
  cost: string;
  isSelected: boolean;
  onSelect: () => void;
}

function YieldOption({ name, detail, percent, cost, isSelected, onSelect }: YieldOptionProps) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-accent",
        isSelected && "font-semibold text-link",
      )}
    >
      <span>
        {name}
        <span className="block text-xs font-normal text-muted-foreground">{detail}</span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        {formatNumber(percent)}%
        {cost && <span className="block text-xs font-normal text-muted-foreground">{cost}</span>}
      </span>
    </button>
  );
}

function CustomYieldForm({
  initialPercent,
  onSubmit,
}: {
  initialPercent: number | null;
  onSubmit: (percent: number) => void;
}) {
  const [text, setText] = useState(formatNumber(initialPercent));
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Dialogs can sit inside another form, which must not be submitted too.
    event.stopPropagation();
    const percent = parseNumber(text);
    if (isValidYieldPercent(percent)) onSubmit(percent);
    else setError("Enter a percent, such as 72.");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <LabeledField label="Or type your own yield">
        {(id) => (
          <div className="flex items-center gap-2">
            <Input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              placeholder="100"
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="w-24"
            />
            %<Button className="ml-auto">Use</Button>
          </div>
        )}
      </LabeledField>
      <FormError message={error} />
    </form>
  );
}
