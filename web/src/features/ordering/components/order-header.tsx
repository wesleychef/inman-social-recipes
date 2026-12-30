"use client";

import Link from "next/link";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { SegmentedLinks } from "@/components/shared/segmented-links";
import { Button } from "@/components/ui/button";
import { formatCount, formatMoney, formatPercent } from "@/domain/format";
import { type Order, orderToText } from "@/domain/ordering";
import type { PriceAlert } from "@/domain/price-alerts";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { resetOrder, setOrderPacks } from "../actions";
import { orderHref, type OrderView } from "../order-view";

const ALERTS_IN_BANNER = 5;

interface OrderHeaderProps {
  order: Order;
  alerts: PriceAlert[];
  view: OrderView;
}

export function OrderHeader({ order, alerts, view }: OrderHeaderProps) {
  const { run, isPending } = useKitchenAction();
  const copyOrder = async () => {
    try {
      await navigator.clipboard.writeText(orderToText(order));
      toast("Order copied");
    } catch {
      toast.error("Copy was blocked by the browser");
    }
  };

  return (
    <>
      <PageHeader
        title="Order sheet"
        subtitle={`${formatCount(order.itemCount, "item")} to order, ${formatMoney(order.approvedTotal)} approved`}
        actions={
          <>
            <Button
              variant="secondary"
              disabled={isPending || order.itemCount === 0}
              onClick={() => run(resetOrder, { undo: ({ removed }) => setOrderPacks(removed) })}
            >
              Reset
            </Button>
            <Button onClick={() => void copyOrder()} disabled={order.suppliers.length === 0}>
              Copy order
            </Button>
          </>
        }
      />
      {alerts.length > 0 && view !== "alerts" && <AlertBanner alerts={alerts} />}
      <SegmentedLinks
        label="Order view"
        links={[
          { href: orderHref("sheet"), label: "Order sheet", isActive: view === "sheet" },
          {
            href: orderHref("suppliers"),
            label: `By supplier (${order.itemCount})`,
            isActive: view === "suppliers",
          },
          {
            href: orderHref("alerts"),
            label: `Alerts (${alerts.length})`,
            isActive: view === "alerts",
          },
        ]}
      />
    </>
  );
}

function AlertBanner({ alerts }: { alerts: PriceAlert[] }) {
  const moves = alerts.slice(0, ALERTS_IN_BANNER).map(({ product, changePercent }) => {
    const shortName = product.name.split(",")[0];
    const direction = changePercent > 0 ? "up" : "down";
    return `${shortName} ${direction} ${formatPercent(Math.abs(changePercent))}`;
  });
  const remaining = alerts.length - moves.length;
  return (
    <Link
      href={orderHref("alerts")}
      className="rounded-xl bg-alert px-3.5 py-2.5 text-[13px] font-semibold text-white"
    >
      {formatCount(alerts.length, "price alert")}: {moves.join(" · ")}
      {remaining > 0 && ` · ${remaining} more`}
    </Link>
  );
}
