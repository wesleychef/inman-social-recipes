"use client";

import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { GroupedList, Note } from "@/components/shared/lists";
import { NumberInput } from "@/components/shared/number-input";
import { PageHeader } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import { formatAmount, formatCalendarDate, formatCount, formatMoney } from "@/domain/format";
import { type CountLine, type InventoryCount, valueCountLines } from "@/domain/inventory-counts";
import { groupByCategory } from "@/domain/products";
import { containsSearch } from "@/domain/text";
import { unitLabel } from "@/domain/units";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { changeCountDate, correctCountLine, lockCount, unlockCount } from "../count-actions";
import { CountDateDialog } from "./count-date-dialog";

const ROW_LAYOUT =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3.5 py-1.5 sm:grid-cols-[minmax(0,1fr)_120px_190px]";

interface ClosedCountProps {
  count: InventoryCount;
  lines: CountLine[];
}

/** A past inventory, frozen as it was. Unlocking it allows corrections. */
export function ClosedCount({ count, lines }: ClosedCountProps) {
  const [search, setSearch] = useState("");
  const isUnlocked = count.status === "unlocked";
  const visibleLines = lines.filter((line) =>
    containsSearch(`${line.productName} ${line.category} ${line.supplierName}`, search),
  );

  return (
    <>
      <ClosedCountHeader count={count} lines={lines} />
      {count.note && <Note>{count.note}</Note>}
      <SearchField value={search} onChange={setSearch} placeholder="Search this inventory" />
      <GroupedList
        groups={groupByCategory(visibleLines)}
        emptyMessage="Nothing matches that search."
        renderItem={(line) =>
          isUnlocked ? (
            <EditableLine key={line.productId} countId={count.id} line={line} />
          ) : (
            <LockedLine key={line.productId} line={line} />
          )
        }
      />
    </>
  );
}

function ClosedCountHeader({ count, lines }: ClosedCountProps) {
  const { run, isPending } = useKitchenAction();
  const [isChangingDate, setIsChangingDate] = useState(false);
  const { total, countedItems, totalItems } = valueCountLines(lines);
  const isUnlocked = count.status === "unlocked";
  const summary =
    countedItems > 0 ? `${countedItems} counted, ${formatMoney(total)}` : "no counts entered";

  return (
    <>
      <PageHeader
        title={formatCalendarDate(count.date)}
        subtitle={
          <>
            {isUnlocked ? (
              <span className="text-destructive">Unlocked for editing</span>
            ) : (
              "Closed and locked"
            )}
            , {formatCount(totalItems, "item")}, {summary}
          </>
        }
        actions={
          isUnlocked ? (
            <>
              <Button variant="secondary" onClick={() => setIsChangingDate(true)}>
                Change date
              </Button>
              <Button disabled={isPending} onClick={() => run(() => lockCount(count.id))}>
                Lock again
              </Button>
            </>
          ) : (
            <ConfirmDialog
              trigger={
                <Button variant="secondary" disabled={isPending}>
                  Unlock
                </Button>
              }
              title={`Unlock ${formatCalendarDate(count.date)}?`}
              description="You’ll be able to change its counts and prices. Lock it again when you’re done."
              cancelLabel="Keep it locked"
              confirmLabel="Unlock"
              onConfirm={() => run(() => unlockCount(count.id))}
            />
          )
        }
      />
      {isChangingDate && (
        <CountDateDialog
          title="Change the date"
          description="Your counts stay as they are."
          submitLabel="Save"
          initialDate={count.date}
          onSubmit={(date) => changeCountDate(count.id, date)}
          onClose={() => setIsChangingDate(false)}
        />
      )}
    </>
  );
}

function LockedLine({ line }: { line: CountLine }) {
  const { productName, quantity, unit, unitPrice, supplierName } = line;
  return (
    <div className={ROW_LAYOUT}>
      <strong className="font-semibold">{productName}</strong>
      <span className="text-right tabular-nums sm:text-left">
        {quantity === null ? (
          <span className="text-xs text-muted-foreground">No count</span>
        ) : (
          formatAmount(quantity, unit)
        )}
      </span>
      <span className="col-span-full text-right tabular-nums sm:col-span-1">
        {unitPrice === null ? (
          <span className="text-xs text-muted-foreground">No price</span>
        ) : (
          <>
            {formatMoney(unitPrice)} / {unitLabel(unit)}
            <span className="block text-xs text-muted-foreground">
              {quantity === null ? supplierName : `${formatMoney(quantity * unitPrice)} total`}
            </span>
          </>
        )}
      </span>
    </div>
  );
}

function EditableLine({ countId, line }: { countId: string; line: CountLine }) {
  const { productId, productName, quantity, unit, unitPrice } = line;
  const { run } = useKitchenAction();
  const correct = (field: "quantity" | "unitPrice", value: number | null) => {
    if (value !== null && value < 0) {
      toast.error("Enter a number");
      return;
    }
    const previous = line[field];
    run(() => correctCountLine(countId, productId, { [field]: value }), {
      undo: () => correctCountLine(countId, productId, { [field]: previous }),
    });
  };

  return (
    <div className={ROW_LAYOUT}>
      <strong className="font-semibold">{productName}</strong>
      <span className="flex items-center gap-1.5">
        <NumberInput
          aria-label={`Counted, ${productName}`}
          value={quantity}
          placeholder="–"
          onCommit={(value) => correct("quantity", value)}
          className="w-[70px] px-2"
        />
        {unitLabel(unit)}
      </span>
      <span className="col-span-full flex items-center justify-end gap-1.5 sm:col-span-1">
        $
        <NumberInput
          aria-label={`Price, ${productName}`}
          value={unitPrice}
          placeholder="–"
          onCommit={(value) => correct("unitPrice", value)}
          className="w-[84px] px-2"
        />
        / {unitLabel(unit)}
      </span>
    </div>
  );
}
