/** The three views of the order screen, kept in the address: /order?view=alerts */

export const ORDER_VIEWS = ["sheet", "suppliers", "alerts"] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

export function parseOrderView(value: string | string[] | undefined): OrderView {
  return ORDER_VIEWS.find((view) => view === value) ?? "sheet";
}

export function orderHref(view: OrderView): string {
  return view === "sheet" ? "/order" : `/order?view=${view}`;
}
