"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ListCard, Note } from "@/components/shared/lists";
import { SectionHeading } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { formatCalendarDate, formatCount, formatMoney, formatShortDate } from "@/domain/format";
import type { CountValue, InventoryCount } from "@/domain/inventory-counts";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { retrieveCount } from "../count-actions";

export interface PastCount {
  count: InventoryCount;
  value: CountValue;
  /** How much more or less it was worth than the count before it. Null for the first. */
  changeFromPrevious: number | null;
}

export function PastCountList({ counts }: { counts: PastCount[] }) {
  if (counts.length === 0) return <Note>No closed inventories yet.</Note>;
  return (
    <ListCard>
      {counts.map(({ count, value, changeFromPrevious }) => {
        const { countedItems, totalItems, total } = value;
        const hasCounts = countedItems > 0;
        return (
          <Link
            key={count.id}
            href={`/inventory/past/${count.id}`}
            className="flex items-center justify-between gap-3 px-3.5 py-2 hover:bg-muted"
          >
            <span>
              <strong className="font-semibold">{formatCalendarDate(count.date)}</strong>
              <span className="block text-xs text-muted-foreground">
                {count.status === "unlocked" ? (
                  <span className="text-destructive">Unlocked</span>
                ) : (
                  "Closed"
                )}
                ,{" "}
                {hasCounts
                  ? `${countedItems} of ${totalItems} counted`
                  : `${formatCount(totalItems, "item")}, no counts`}
              </span>
            </span>
            <span className="text-right tabular-nums">
              <strong className="font-semibold">{hasCounts ? formatMoney(total) : "–"}</strong>
              {changeFromPrevious !== null && (
                <span className="block text-xs text-muted-foreground">
                  {changeFromPrevious >= 0 ? "up" : "down"}{" "}
                  {formatMoney(Math.abs(changeFromPrevious))}
                </span>
              )}
            </span>
          </Link>
        );
      })}
    </ListCard>
  );
}

export function CanceledCountList({ counts }: { counts: PastCount[] }) {
  const router = useRouter();
  const { run, isPending } = useKitchenAction();
  if (counts.length === 0) return null;
  return (
    <>
      <SectionHeading>Canceled</SectionHeading>
      <ListCard>
        {counts.map(({ count, value }) => (
          <div key={count.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
            <div>
              <strong className="font-semibold">{formatCalendarDate(count.date)}</strong>
              <p className="text-xs text-muted-foreground">
                Canceled {count.canceledAt && formatShortDate(count.canceledAt)},{" "}
                {value.countedItems > 0 ? `${value.countedItems} counted` : "no counts"}
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              disabled={isPending}
              onClick={() =>
                run(() => retrieveCount(count.id), { onSuccess: () => router.push("/inventory") })
              }
            >
              Retrieve
            </Button>
          </div>
        ))}
      </ListCard>
    </>
  );
}
