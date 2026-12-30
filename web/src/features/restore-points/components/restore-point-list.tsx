"use client";

import { useState } from "react";

import { FormError, SelectField } from "@/components/shared/form-fields";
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
import { formatCalendarDate, formatCount, formatDateTime, formatTime } from "@/domain/format";
import { joinNames } from "@/domain/text";
import { useKitchenAction } from "@/hooks/use-kitchen-action";
import type { RestoreChange, RestoreScope } from "@/server/repositories/kitchen-snapshot";
import type { RestorePointSummary } from "@/server/repositories/restore-points";

import { createRestorePoint, previewRestore, restoreKitchen } from "../actions";

const SCOPE_OPTIONS: { value: RestoreScope; label: string }[] = [
  { value: "everything", label: "Everything" },
  { value: "recipes", label: "Recipes only" },
  { value: "products", label: "Products and prices only" },
];

export function SaveRestorePointButton() {
  const { run, isPending } = useKitchenAction();
  return (
    <Button variant="secondary" disabled={isPending} onClick={() => run(createRestorePoint)}>
      {isPending ? "Saving…" : "Save one now"}
    </Button>
  );
}

function restorePointName(point: RestorePointSummary): string {
  if (point.reason === "manual") return "Saved by you";
  if (point.reason === "before_restore") return "Before your last restore";
  return formatCalendarDate(point.kitchenDate);
}

function restorePointTime(point: RestorePointSummary): string {
  return point.reason === "daily"
    ? `Before the first change that day, ${formatTime(point.createdAt)}`
    : formatDateTime(point.createdAt);
}

/** What each scope would change, for the restore point that is open. */
interface OpenRestore {
  point: RestorePointSummary;
  changes: Record<RestoreScope, RestoreChange[]>;
}

export function RestorePointList({ points }: { points: RestorePointSummary[] }) {
  const { run, isPending } = useKitchenAction();
  const [openRestore, setOpenRestore] = useState<OpenRestore | null>(null);
  if (points.length === 0) {
    return <Note>The first one is saved before your next change.</Note>;
  }

  const check = (point: RestorePointSummary) =>
    run(() => previewRestore(point.id), {
      onSuccess: (changes) => setOpenRestore({ point, changes }),
    });

  return (
    <>
      <ListCard>
        {points.map((point) => (
          <div key={point.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
            <div>
              <strong className="font-semibold">{restorePointName(point)}</strong>
              <p className="text-xs text-muted-foreground">
                {restorePointTime(point)}. {formatCount(point.recipeCount, "recipe")},{" "}
                {formatCount(point.productCount, "product")}
              </p>
            </div>
            <Button size="sm" variant="secondary" disabled={isPending} onClick={() => check(point)}>
              Restore
            </Button>
          </div>
        ))}
      </ListCard>
      {openRestore && <RestoreDialog {...openRestore} onClose={() => setOpenRestore(null)} />}
    </>
  );
}

function RestoreDialog({ point, changes, onClose }: OpenRestore & { onClose: () => void }) {
  const { run, isPending } = useKitchenAction();
  const [scope, setScope] = useState<RestoreScope>("everything");
  const [error, setError] = useState<string | null>(null);
  const hasChanges = changes[scope].length > 0;

  const restore = () =>
    run(() => restoreKitchen(point.id, scope), { onSuccess: onClose, onError: setError });

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Go back to {restorePointName(point)}?</DialogTitle>
          <DialogDescription>
            Today’s version is saved first, so you can undo this.
          </DialogDescription>
        </DialogHeader>
        <SelectField
          label="What to put back"
          value={scope}
          options={SCOPE_OPTIONS}
          onChange={setScope}
        />
        <p>{describeChanges(changes[scope])}</p>
        <FormError message={error} />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={restore} disabled={isPending || !hasChanges}>
            {isPending ? "Restoring…" : "Restore"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Puts back 3 recipes, 12 products. Takes out 1 recipe added since then." */
function describeChanges(changes: RestoreChange[]): string {
  if (changes.length === 0) {
    return "Nothing has changed since then, so there is nothing to put back.";
  }
  const list = (key: "putBack" | "takenOut") =>
    joinNames(
      changes
        .filter((change) => change[key] > 0)
        .map((change) => formatCount(change[key], change.singular, change.plural)),
    );
  const putBack = list("putBack");
  const takenOut = list("takenOut");
  return [putBack && `Puts back ${putBack}.`, takenOut && `Takes out ${takenOut} added since then.`]
    .filter(Boolean)
    .join(" ");
}
