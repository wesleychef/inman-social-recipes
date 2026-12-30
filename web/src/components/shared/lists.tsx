import type { ReactNode } from "react";

import type { CategoryGroup } from "@/domain/products";
import { cn } from "@/lib/utils";

/** The white rounded surface that lists and tables sit on. */
export function ListCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("divide-y overflow-hidden rounded-xl bg-card", className)}>{children}</div>
  );
}

/** A single line of text on a card, for empty lists and short notes. */
export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("rounded-xl bg-card px-3.5 py-3 text-sm text-muted-foreground", className)}>
      {children}
    </p>
  );
}

interface GroupedListProps<T> {
  groups: CategoryGroup<T>[];
  /** Column titles, hidden on phones where rows stack. */
  header?: ReactNode;
  emptyMessage: string;
  renderItem: (item: T) => ReactNode;
}

/** A card of rows under category headings, used by the inventory, sizes and order screens. */
export function GroupedList<T>({ groups, header, emptyMessage, renderItem }: GroupedListProps<T>) {
  if (groups.length === 0) return <Note>{emptyMessage}</Note>;
  return (
    <ListCard>
      {header}
      {groups.map(({ category, items }) => (
        <section key={category} aria-label={category} className="divide-y">
          <h2 className="bg-muted px-3.5 py-1.5 text-xs font-semibold text-muted-foreground">
            {category} · {items.length}
          </h2>
          {items.map(renderItem)}
        </section>
      ))}
    </ListCard>
  );
}

/** A label with a large number under it. */
export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
