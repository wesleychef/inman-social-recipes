/**
 * Remembers how to undo the last change, so saying "undo" works as well as tapping the
 * button in the toast. It lives outside React because the change and the command come from
 * different parts of the page.
 */

type Undo = () => void;

let lastUndo: Undo | null = null;

export function rememberUndo(undo: Undo | null): void {
  lastUndo = undo;
}

/** Runs the last undo once. Returns false when there is nothing to undo. */
export function undoLastChange(): boolean {
  if (!lastUndo) return false;
  const undo = lastUndo;
  lastUndo = null;
  undo();
  return true;
}
