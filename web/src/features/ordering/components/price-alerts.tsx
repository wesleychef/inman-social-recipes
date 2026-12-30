"use client";

import { type FormEvent, useState } from "react";

import { FormError, TextField } from "@/components/shared/form-fields";
import { ListCard, Note } from "@/components/shared/lists";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatAmount, formatCount, formatMoney, formatPercent } from "@/domain/format";
import { parseNumber } from "@/domain/numbers";
import type { PriceAlert } from "@/domain/price-alerts";
import { supplierLabel } from "@/domain/products";
import type { PriceAlertLimits } from "@/domain/types";
import { useKitchenAction } from "@/hooks/use-kitchen-action";
import { cn } from "@/lib/utils";

import { acknowledgePriceAlerts, restorePriceAlerts, saveAlertLimits } from "../actions";

export interface PriceAlertItem extends PriceAlert {
  /** How many plates the price change affects. */
  plateCount: number;
}

interface PriceAlertsProps {
  alerts: PriceAlertItem[];
  limits: PriceAlertLimits;
}

/** Prices that moved past the limits, and what they affect. */
export function PriceAlerts({ alerts, limits }: PriceAlertsProps) {
  const { run, isPending } = useKitchenAction();
  const [isEditingLimits, setIsEditingLimits] = useState(false);
  const markAllSeen = () =>
    run(acknowledgePriceAlerts, { undo: ({ previous }) => restorePriceAlerts(previous) });

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-card px-3.5 py-1.5 text-xs text-muted-foreground">
        <span className="flex-1">
          Flags a {limits.changePercent}% change, or {limits.expensiveChangePercent}% on expensive
          items.
        </span>
        {alerts.length > 0 && (
          <Button
            variant="link"
            className="p-0 font-semibold text-link"
            disabled={isPending}
            onClick={markAllSeen}
          >
            Mark all seen
          </Button>
        )}
        <Button
          variant="link"
          className="p-0 font-semibold text-link"
          onClick={() => setIsEditingLimits(true)}
        >
          Limits
        </Button>
      </div>
      {alerts.length === 0 ? (
        <Note>Nothing has moved past your limits.</Note>
      ) : (
        <ListCard>
          {alerts.map((alert) => (
            <PriceAlertRow key={alert.offer.id} alert={alert} />
          ))}
        </ListCard>
      )}
      {isEditingLimits && (
        <AlertLimitsDialog limits={limits} onClose={() => setIsEditingLimits(false)} />
      )}
    </>
  );
}

function PriceAlertRow({ alert }: { alert: PriceAlertItem }) {
  const { product, offer, previousPrice, changePercent, isExpensive, plateCount } = alert;
  const isIncrease = changePercent > 0;
  const details = [
    supplierLabel(offer),
    `${formatMoney(previousPrice)} to ${formatMoney(offer.price)} for ${formatAmount(offer.packQuantity, offer.packUnit)}`,
    isExpensive ? "expensive item" : null,
    plateCount > 0 ? `on ${formatCount(plateCount, "plate")}` : null,
  ];
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2">
      <div>
        <strong className="font-semibold">{product.name}</strong>
        <p className="text-xs text-muted-foreground">{details.filter(Boolean).join(", ")}</p>
      </div>
      <strong
        className={cn(
          "shrink-0 font-semibold tabular-nums",
          isIncrease ? "text-destructive" : "text-success",
        )}
      >
        {isIncrease ? "Up" : "Down"} {formatPercent(Math.abs(changePercent))}
      </strong>
    </div>
  );
}

const LIMIT_FIELDS: { key: keyof PriceAlertLimits; label: string }[] = [
  { key: "changePercent", label: "Alert when a price moves, %" },
  { key: "expensiveChangePercent", label: "Expensive items alert at, %" },
  { key: "expensivePackPrice", label: "Expensive means a pack over, $" },
  { key: "expensivePricePerPound", label: "Or meat and seafood over, $ per lb" },
];

function AlertLimitsDialog({ limits, onClose }: { limits: PriceAlertLimits; onClose: () => void }) {
  const { run, isPending } = useKitchenAction();
  const [values, setValues] = useState(() => mapLimits((key) => String(limits[key])));
  const [error, setError] = useState<string | null>(null);

  const save = (event: FormEvent) => {
    event.preventDefault();
    const nextLimits = mapLimits((key) => parseNumber(values[key]) ?? Number.NaN);
    run(() => saveAlertLimits(nextLimits), { onSuccess: onClose, onError: setError });
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form onSubmit={save} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Price alert limits</DialogTitle>
            <DialogDescription>
              Small moves on expensive items cost more, so they have a tighter limit.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {LIMIT_FIELDS.map(({ key, label }) => (
              <TextField
                key={key}
                label={label}
                inputMode="decimal"
                value={values[key]}
                onChange={(value) => setValues((current) => ({ ...current, [key]: value }))}
              />
            ))}
          </div>
          <FormError message={error} />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Builds an object with one value per limit. */
function mapLimits<Value>(
  valueFor: (key: keyof PriceAlertLimits) => Value,
): Record<keyof PriceAlertLimits, Value> {
  return {
    changePercent: valueFor("changePercent"),
    expensiveChangePercent: valueFor("expensiveChangePercent"),
    expensivePackPrice: valueFor("expensivePackPrice"),
    expensivePricePerPound: valueFor("expensivePricePerPound"),
  };
}
