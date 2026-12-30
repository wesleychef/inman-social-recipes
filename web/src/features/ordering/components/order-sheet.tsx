import { GroupedList } from "@/components/shared/lists";
import { formatAmount, formatMoney } from "@/domain/format";
import type { PacksByProduct } from "@/domain/ordering";
import {
  findCostingOffer,
  groupByCategory,
  type PricedOffer,
  sortByName,
  supplierLabel,
} from "@/domain/products";
import type { Product } from "@/domain/types";
import { cn } from "@/lib/utils";

import { PackStepper } from "./pack-stepper";

/** On phones the stepper sits beside the name and price. On wider screens, one line. */
export const ORDER_ROW_LAYOUT =
  "grid grid-cols-[minmax(0,1fr)_124px] items-center gap-x-2.5 px-3.5 sm:grid-cols-[minmax(0,1fr)_130px_124px_110px]";

interface OrderSheetProps {
  products: Product[];
  packsByProduct: PacksByProduct;
}

/** Everything that can be ordered, with a stepper for how many packs. */
export function OrderSheet({ products, packsByProduct }: OrderSheetProps) {
  const orderable = sortByName(products.filter((product) => !product.isMadeInHouse));
  return (
    <GroupedList
      groups={groupByCategory(orderable)}
      emptyMessage="Nothing here."
      header={
        <div
          className={cn(
            ORDER_ROW_LAYOUT,
            "hidden py-1.5 text-xs font-semibold text-muted-foreground sm:grid",
          )}
        >
          <span>Item</span>
          <span>Price</span>
          <span className="text-center">Amount</span>
          <span>From</span>
        </div>
      }
      renderItem={(product) => (
        <OrderSheetRow key={product.id} product={product} packs={packsByProduct[product.id] ?? 0} />
      )}
    />
  );
}

function OrderSheetRow({ product, packs }: { product: Product; packs: number }) {
  const offer = findCostingOffer(product);
  return (
    <div className={cn(ORDER_ROW_LAYOUT, "py-1.5")}>
      <span>
        <strong className="font-semibold">{product.name}</strong>
        {product.isSample && <span className="block text-xs text-muted-foreground">Sample</span>}
      </span>
      <span className="max-sm:row-start-2">
        {offer ? <PackPrice offer={offer} /> : <span className="text-destructive">No price</span>}
      </span>
      <div className="max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1">
        <PackStepper productId={product.id} productName={product.name} packs={packs} />
      </div>
      <span className="font-semibold text-success max-sm:hidden">
        {offer && supplierLabel(offer)}
        {offer && !offer.isApproved && (
          <span className="block text-xs font-normal text-destructive">Not approved</span>
        )}
      </span>
    </div>
  );
}

function PackPrice({ offer }: { offer: PricedOffer }) {
  return (
    <span className="tabular-nums">
      {formatMoney(offer.price)}{" "}
      <span className="text-xs text-muted-foreground">
        {formatAmount(offer.packQuantity, offer.packUnit)}
        {/* The supplier has its own column on wider screens. */}
        <span className="block sm:hidden">
          {supplierLabel(offer)}
          {!offer.isApproved && ", not approved"}
        </span>
      </span>
    </span>
  );
}
