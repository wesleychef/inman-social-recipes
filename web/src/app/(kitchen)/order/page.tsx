import type { Metadata } from "next";

import { buildOrder } from "@/domain/ordering";
import { countPlatesUsingProduct, findPriceAlerts } from "@/domain/price-alerts";
import { OrderHeader } from "@/features/ordering/components/order-header";
import { OrderSheet } from "@/features/ordering/components/order-sheet";
import { PriceAlerts } from "@/features/ordering/components/price-alerts";
import { SupplierOrders } from "@/features/ordering/components/supplier-orders";
import { parseOrderView } from "@/features/ordering/order-view";
import { requireManagerPage } from "@/server/access";
import { db } from "@/server/db/client";
import { getKitchen } from "@/server/kitchen";
import { fetchOrderPacks } from "@/server/repositories/order-lines";

export const metadata: Metadata = { title: "Order" };

export default async function OrderPage({ searchParams }: PageProps<"/order">) {
  await requireManagerPage();
  const view = parseOrderView((await searchParams).view);
  const kitchen = await getKitchen();
  const packsByProduct = await fetchOrderPacks(db);
  const order = buildOrder(kitchen, packsByProduct);
  const alerts = findPriceAlerts(kitchen);

  return (
    <>
      <OrderHeader order={order} alerts={alerts} view={view} />
      {view === "sheet" && (
        <OrderSheet products={Object.values(kitchen.products)} packsByProduct={packsByProduct} />
      )}
      {view === "suppliers" && <SupplierOrders order={order} />}
      {view === "alerts" && (
        <PriceAlerts
          alerts={alerts.map((alert) => ({
            ...alert,
            plateCount: countPlatesUsingProduct(kitchen, alert.product.id),
          }))}
          limits={kitchen.settings.priceAlertLimits}
        />
      )}
    </>
  );
}
