"use client";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { formatCount } from "@/domain/format";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { emptyTrash } from "../actions";

export function EmptyTrashButton({ itemCount }: { itemCount: number }) {
  const { run, isPending } = useKitchenAction();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" disabled={isPending}>
          Empty trash
        </Button>
      }
      title="Empty the trash?"
      description={`This erases ${formatCount(itemCount, "item")} for good, including older versions. You can’t get them back.`}
      cancelLabel="Keep them"
      confirmLabel="Erase for good"
      onConfirm={() => run(emptyTrash)}
    />
  );
}
