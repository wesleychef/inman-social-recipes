"use client";

import { ListCard, Note } from "@/components/shared/lists";
import { SectionHeading } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { formatAmount, formatMoney } from "@/domain/format";
import type { Order, OrderLine, SupplierOrder, UnapprovedOrderLine } from "@/domain/ordering";
import { type PricedOffer, supplierLabel } from "@/domain/products";
import type { Product } from "@/domain/types";
import { unitLabel } from "@/domain/units";
import { setOfferApprovals } from "@/features/inventory/product-actions";
import { useKitchenAction } from "@/hooks/use-kitchen-action";
import { cn } from "@/lib/utils";

import { receiveOrder, setOrderPacks } from "../actions";
import { ORDER_ROW_LAYOUT } from "./order-sheet";
import { PackStepper } from "./pack-stepper";

/** The order split by supplier, ready to send, with anything unapproved at the top. */
export function SupplierOrders({ order }: { order: Order }) {
  const { suppliers, needsApproval } = order;
  if (order.itemCount === 0) {
    return <Note>Nothing to order yet. Add amounts on the order sheet.</Note>;
  }
  return (
    <>
      {needsApproval.length > 0 && <NeedsApproval lines={needsApproval} />}
      {suppliers.map((supplierOrder) => (
        <SupplierOrderCard key={supplierOrder.supplierName} order={supplierOrder} />
      ))}
    </>
  );
}

function NeedsApproval({ lines }: { lines: UnapprovedOrderLine[] }) {
  return (
    <>
      <SectionHeading>Needs your approval</SectionHeading>
      <ListCard>
        {lines.map(({ product, packs, offers }) => (
          <div key={product.id} className={cn(ORDER_ROW_LAYOUT, "py-2")}>
            <div className="sm:col-span-2">
              <strong className="block font-semibold">{product.name}</strong>
              {offers.length === 0 && (
                <span className="text-xs text-muted-foreground">No supplier prices yet.</span>
              )}
              {offers.map((offer) => (
                <ApproveOfferButton key={offer.id} product={product} offer={offer} />
              ))}
            </div>
            <PackStepper productId={product.id} productName={product.name} packs={packs} />
          </div>
        ))}
      </ListCard>
    </>
  );
}

function SupplierOrderCard({ order }: { order: SupplierOrder }) {
  const { supplierName, lines, total } = order;
  const { run, isPending } = useKitchenAction();
  const productIds = lines.map((line) => line.product.id);
  const receive = () =>
    run(() => receiveOrder(supplierName, productIds), {
      undo: ({ removed }) => setOrderPacks(removed),
    });

  return (
    <>
      <div className="mt-1 flex items-center gap-3 rounded-xl bg-card px-3.5 py-2">
        <h2 className="flex-1 text-base font-semibold">{supplierName}</h2>
        <strong className="font-semibold tabular-nums">{formatMoney(total)}</strong>
        <Button size="sm" variant="secondary" disabled={isPending} onClick={receive}>
          Received
        </Button>
      </div>
      <ListCard>
        {lines.map((line) => (
          <SupplierOrderLine key={line.product.id} line={line} />
        ))}
      </ListCard>
    </>
  );
}

function SupplierOrderLine({ line }: { line: OrderLine }) {
  const { product, offer, packs, total, cheaperUnapprovedOffer } = line;
  return (
    <div className={cn(ORDER_ROW_LAYOUT, "py-1.5")}>
      <span>
        <strong className="block font-semibold">{product.name}</strong>
        {cheaperUnapprovedOffer && (
          <ApproveOfferButton product={product} offer={cheaperUnapprovedOffer} />
        )}
      </span>
      <span className="tabular-nums max-sm:row-start-2">
        {formatMoney(offer.price)}{" "}
        <span className="text-xs text-muted-foreground">
          {formatAmount(offer.packQuantity, offer.packUnit)}
        </span>
      </span>
      <div className="max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1">
        <PackStepper productId={product.id} productName={product.name} packs={packs} />
      </div>
      <strong className="text-right font-semibold tabular-nums max-sm:hidden">
        {formatMoney(total)}
      </strong>
    </div>
  );
}

function ApproveOfferButton({ product, offer }: { product: Product; offer: PricedOffer }) {
  const { run, isPending } = useKitchenAction();
  const approve = () =>
    run(() => setOfferApprovals([{ offerId: offer.id, approval: "approved" }]), {
      undo: () => setOfferApprovals([{ offerId: offer.id, approval: offer.approval }]),
    });
  return (
    <Button
      variant="link"
      disabled={isPending}
      onClick={approve}
      className="h-auto justify-start p-0 text-xs font-semibold whitespace-normal text-destructive"
    >
      Approve {supplierLabel(offer)}, {formatMoney(offer.pricePerStockUnit)} /{" "}
      {unitLabel(product.stockUnit)}
    </Button>
  );
}
