"use client";

import { type FormEvent, useState } from "react";

import { FormError, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useKitchenAction } from "@/hooks/use-kitchen-action";
import type { ActionResult } from "@/lib/action-result";

interface CountDateDialogProps {
  title: string;
  description: string;
  submitLabel: string;
  initialDate: string;
  onSubmit: (date: string) => Promise<ActionResult>;
  onClose: () => void;
}

/** Asks for a date, to start an inventory or to move one to another day. */
export function CountDateDialog({
  title,
  description,
  submitLabel,
  initialDate,
  onSubmit,
  onClose,
}: CountDateDialogProps) {
  const { run, isPending } = useKitchenAction();
  const [date, setDate] = useState(initialDate);
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(() => onSubmit(date), { onSuccess: onClose, onError: setError });
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <TextField label="Inventory date" type="date" value={date} onChange={setDate} />
          <FormError message={error} />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={isPending}>{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
