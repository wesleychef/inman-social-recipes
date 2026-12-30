import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { switchCookView } from "@/features/cook-view/actions";

/** Less common things a manager can do, kept at the bottom of the recipe list. */
export function RecipeTools({ trashCount }: { trashCount: number }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <form action={switchCookView.bind(null, true)}>
        <ToolButton>Cook view</ToolButton>
      </form>
      <ToolButton asChild>
        <Link href="/recipes/restore-points">Restore points</Link>
      </ToolButton>
      <ToolButton asChild>
        <Link href="/recipes/trash">Trash{trashCount > 0 && ` (${trashCount})`}</Link>
      </ToolButton>
    </div>
  );
}

function ToolButton({ asChild, children }: { asChild?: boolean; children: ReactNode }) {
  return (
    <Button asChild={asChild} size="sm" className="bg-card text-link hover:bg-white">
      {children}
    </Button>
  );
}
