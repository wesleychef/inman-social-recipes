"use client";

import { toast } from "sonner";

import { NumberInput } from "@/components/shared/number-input";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { formatMoney, formatShortDate } from "@/domain/format";
import { UNKNOWN_SUPPLIER_LABEL } from "@/domain/products";
import type { Supplier } from "@/domain/types";
import { unitLabel } from "@/domain/units";
import { useKitchenAction } from "@/hooks/use-kitchen-action";
import { cn } from "@/lib/utils";

import { recordStock, undoRecordStock } from "../count-actions";
import type { InventoryItem } from "../inventory-item";
import { assignSupplier } from "../product-actions";

function rowLayout(isCounting: boolean): string {
  return cn(
    "grid items-center gap-2.5 px-3.5",
    isCounting
      ? "grid-cols-[minmax(0,1fr)_112px] sm:grid-cols-[minmax(0,1fr)_112px_190px]"
      : "grid-cols-[minmax(0,1fr)_minmax(110px,190px)]",
  );
}

export function InventoryListHeader({ isCounting }: { isCounting: boolean }) {
  return (
    <div
      className={cn(
        rowLayout(isCounting),
        "hidden py-1.5 text-xs font-semibold text-muted-foreground sm:grid",
      )}
    >
      <span>Item</span>
      {isCounting && <span>Counted</span>}
      <span className="text-right">Price</span>
    </div>
  );
}

interface InventoryRowProps {
  item: InventoryItem;
  isCounting: boolean;
  /** Suppliers to pick from when the price was entered without one. */
  assignableSuppliers: Supplier[];
  onEdit: () => void;
}

export function InventoryRow({ item, isCounting, assignableSuppliers, onEdit }: InventoryRowProps) {
  const { product } = item;
  return (
    <div className={cn(rowLayout(isCounting), "py-1.5")}>
      <div>
        <Button
          variant="link"
          onClick={onEdit}
          className="h-auto p-0 text-left font-semibold whitespace-normal text-foreground"
        >
          {product.name}
        </Button>
        {product.isSample && <span className="block text-xs text-muted-foreground">Sample</span>}
      </div>
      {isCounting && <CountInput item={item} />}
      <div className={cn("text-right tabular-nums", isCounting && "col-span-full sm:col-span-1")}>
        <PriceCell item={item} assignableSuppliers={assignableSuppliers} />
      </div>
    </div>
  );
}

function CountInput({ item }: { item: InventoryItem }) {
  const { product, countedQuantity } = item;
  const { run } = useKitchenAction();
  const save = (quantity: number | null) => {
    if (quantity === null || quantity < 0) {
      toast.error("Enter a number");
      return;
    }
    run(() => recordStock(product.id, quantity), {
      undo: ({ previous }) => undoRecordStock(product.id, previous),
    });
  };
  return (
    <div className="flex items-center gap-1.5">
      <NumberInput
        aria-label={`Counted, ${product.name}`}
        value={countedQuantity}
        placeholder="–"
        onCommit={save}
        className="w-[70px] border-transparent bg-secondary px-2 shadow-none"
      />
      {unitLabel(product.stockUnit)}
    </div>
  );
}

function PriceCell({
  item,
  assignableSuppliers,
}: Pick<InventoryRowProps, "item" | "assignableSuppliers">) {
  const { product, pricePerStockUnit, priceSupplier, priceUpdatedAt, unassignedOfferId } = item;
  if (pricePerStockUnit === null) return <span className="text-destructive">No price yet</span>;

  const canAssign = unassignedOfferId !== null && assignableSuppliers.length > 0;
  return (
    <>
      {formatMoney(pricePerStockUnit)} / {unitLabel(product.stockUnit)}
      {canAssign ? (
        <SupplierPicker
          productName={product.name}
          offerId={unassignedOfferId}
          suppliers={assignableSuppliers}
        />
      ) : (
        <span className="block text-xs text-muted-foreground">
          {priceSupplier ?? UNKNOWN_SUPPLIER_LABEL}
          {priceUpdatedAt && `, ${formatShortDate(priceUpdatedAt)}`}
        </span>
      )}
    </>
  );
}

function SupplierPicker({
  productName,
  offerId,
  suppliers,
}: {
  productName: string;
  offerId: string;
  suppliers: Supplier[];
}) {
  const { run, isPending } = useKitchenAction();
  const assign = (supplierId: string) =>
    run(() => assignSupplier({ offerId, supplierId, approval: "approved" }), {
      undo: () => assignSupplier({ offerId, supplierId: null, approval: "default" }),
    });

  return (
    <NativeSelect
      size="sm"
      value=""
      disabled={isPending}
      aria-label={`Supplier for ${productName}`}
      onChange={(event) => assign(event.target.value)}
    >
      <NativeSelectOption value="">Pick supplier</NativeSelectOption>
      {suppliers.map((supplier) => (
        <NativeSelectOption key={supplier.id} value={supplier.id}>
          {supplier.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
