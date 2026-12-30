"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { formatCalendarDate, formatCount, formatMoney } from "@/domain/format";
import type { CountValue, InventoryCount } from "@/domain/inventory-counts";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import {
  cancelCount,
  changeCountDate,
  closeCount,
  retrieveCount,
  startCount,
} from "../count-actions";
import { CountDateDialog } from "./count-date-dialog";

interface InventoryHeaderProps {
  openCount: InventoryCount | null;
  /** What has been counted so far. `totalItems` is every product on the list. */
  value: CountValue;
  hasPastCounts: boolean;
  today: string;
  /** Opens the "new inventory" dialog right away, for links and voice commands. */
  startsWithNewCount: boolean;
  onAddProduct: () => void;
}

/** The inventory's title and its main buttons, which change while a count is open. */
export function InventoryHeader({
  openCount,
  value,
  hasPastCounts,
  today,
  startsWithNewCount,
  onAddProduct,
}: InventoryHeaderProps) {
  const router = useRouter();
  const [isStarting, setIsStarting] = useState(startsWithNewCount && !openCount);
  const { countedItems, totalItems, total } = value;

  const closeStartDialog = () => {
    setIsStarting(false);
    if (startsWithNewCount) router.replace("/inventory");
  };

  return (
    <>
      <PageHeader
        title={openCount ? `${formatCalendarDate(openCount.date)} inventory` : "Inventory"}
        subtitle={
          openCount ? (
            <>
              Open, {countedItems} of {totalItems} counted, {formatMoney(total)}
              <OpenCountLinks count={openCount} countedItems={countedItems} />
            </>
          ) : (
            formatCount(totalItems, "item")
          )
        }
        actions={
          <>
            {hasPastCounts && (
              <Button asChild variant="secondary">
                <Link href="/inventory/past">Past inventories</Link>
              </Button>
            )}
            <Button asChild variant="secondary">
              <Link href="/inventory/sizes">Sizes</Link>
            </Button>
            <Button variant="secondary" onClick={onAddProduct}>
              <Plus aria-hidden /> Item
            </Button>
            {openCount ? (
              <>
                <CloseCountButton count={openCount} value={value} />
                <Button asChild>
                  <Link href="/inventory/count">Count</Link>
                </Button>
              </>
            ) : (
              <Button onClick={() => setIsStarting(true)}>New inventory</Button>
            )}
          </>
        }
      />
      {isStarting && (
        <CountDateDialog
          title="New inventory"
          description="Starts a fresh count using today’s prices. Closed inventories don’t change."
          submitLabel="Start"
          initialDate={today}
          onSubmit={startCount}
          onClose={closeStartDialog}
        />
      )}
    </>
  );
}

function OpenCountLinks({ count, countedItems }: { count: InventoryCount; countedItems: number }) {
  const { run } = useKitchenAction();
  const [isChangingDate, setIsChangingDate] = useState(false);
  const linkStyle = "h-auto p-0 text-xs font-semibold";
  const countedNote =
    countedItems > 0
      ? `The ${formatCount(countedItems, "item")} you’ve counted will be put aside with it.`
      : "Nothing has been counted yet.";

  return (
    <span className="mt-0.5 flex gap-4">
      <Button
        variant="link"
        className={`${linkStyle} text-link`}
        onClick={() => setIsChangingDate(true)}
      >
        Change date
      </Button>
      <ConfirmDialog
        trigger={
          <Button variant="link" className={`${linkStyle} text-destructive`}>
            Cancel inventory
          </Button>
        }
        title={`Cancel the ${formatCalendarDate(count.date)} inventory?`}
        description={`${countedNote} You can bring it back from Past inventories with Retrieve.`}
        cancelLabel="Keep it"
        confirmLabel="Yes, cancel it"
        onConfirm={() => run(() => cancelCount(count.id), { undo: () => retrieveCount(count.id) })}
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
    </span>
  );
}

function CloseCountButton({ count, value }: { count: InventoryCount; value: CountValue }) {
  const router = useRouter();
  const { run, isPending } = useKitchenAction();
  const { countedItems, totalItems, total } = value;
  const uncounted = totalItems - countedItems;
  const uncountedNote =
    uncounted > 0 ? ` The ${uncounted} you haven’t counted will be saved as “No count”.` : "";

  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" disabled={isPending}>
          Close inventory
        </Button>
      }
      title={`Close ${formatCalendarDate(count.date)}?`}
      description={`${countedItems} of ${totalItems} items counted, worth ${formatMoney(total)}.${uncountedNote} Counts and prices are locked as they are now. New prices won’t change them.`}
      cancelLabel="Keep counting"
      confirmLabel="Close and lock"
      onConfirm={() =>
        run(() => closeCount(count.id), {
          onSuccess: () => router.push(`/inventory/past/${count.id}`),
        })
      }
    />
  );
}
