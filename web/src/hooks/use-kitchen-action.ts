"use client";

import { useCallback, useTransition } from "react";
import { toast } from "sonner";

import type { ActionResult } from "@/lib/action-result";
import { rememberUndo } from "@/lib/undo-store";

interface RunOptions<Data> {
  /** Adds an Undo button. Receives what the action returned. */
  undo?: (data: Data) => Promise<ActionResult<unknown>>;
  onSuccess?: (data: Data) => void;
  /** Shows the error somewhere better than a toast, such as inside an open dialog. */
  onError?: (message: string) => void;
}

const CONNECTION_ERROR = "That didn’t save. Check your connection and try again.";
const UNDO_TOAST_DURATION_IN_MS = 9000;

/**
 * Runs a server action and handles everything around it: the pending state, the toast,
 * the Undo button and errors.
 *
 *   const { run, isPending } = useKitchenAction();
 *   run(() => setMenuStatus(id, true), { undo: () => setMenuStatus(id, false) });
 */
export function useKitchenAction() {
  const [isPending, startTransition] = useTransition();

  const run = useCallback(function run<Data>(
    action: () => Promise<ActionResult<Data>>,
    { undo, onSuccess, onError }: RunOptions<Data> = {},
  ): void {
    startTransition(async () => {
      const result = await action().catch((error: unknown): ActionResult<Data> => {
        console.error("Server action failed", error);
        return { ok: false, error: CONNECTION_ERROR };
      });
      if (!result.ok) {
        (onError ?? toast.error)(result.error);
        return;
      }

      const runUndo = undo ? () => run(() => undo(result.data)) : null;
      rememberUndo(runUndo);
      if (result.message) {
        toast(result.message, {
          action: runUndo ? { label: "Undo", onClick: runUndo } : undefined,
          duration: runUndo ? UNDO_TOAST_DURATION_IN_MS : undefined,
        });
      }
      onSuccess?.(result.data);
    });
  }, []);

  return { run, isPending };
}
