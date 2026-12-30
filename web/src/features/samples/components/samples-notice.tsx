"use client";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { removeSamples } from "../actions";

/** Says that demo items are invented, and offers to clear them out. */
export function SamplesNotice() {
  const { run, isPending } = useKitchenAction();
  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-card py-1 pr-1.5 pl-3.5 text-xs text-muted-foreground">
      Items marked sample are made up.
      <ConfirmDialog
        trigger={
          <Button variant="link" size="sm" className="text-link" disabled={isPending}>
            Remove samples
          </Button>
        }
        title="Remove the samples?"
        description="This deletes every sample recipe and product. Anything you added or edited stays, along with products your recipes use."
        cancelLabel="Keep them"
        confirmLabel="Remove samples"
        onConfirm={() => run(removeSamples)}
      />
    </div>
  );
}
