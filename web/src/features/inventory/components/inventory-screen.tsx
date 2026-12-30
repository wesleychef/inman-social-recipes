"use client";

import { useState } from "react";

import { FilterChips } from "@/components/shared/filter-chips";
import { GroupedList } from "@/components/shared/lists";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import { formatCount } from "@/domain/format";
import type { CountValue, InventoryCount } from "@/domain/inventory-counts";
import { groupByCategory, isOfferApproved, MADE_IN_HOUSE_LABEL } from "@/domain/products";
import { normalizeText } from "@/domain/text";
import type { Product, Supplier } from "@/domain/types";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import type { InventoryItem } from "../inventory-item";
import { setOfferApprovals } from "../product-actions";
import { InventoryHeader } from "./inventory-header";
import { InventoryListHeader, InventoryRow } from "./inventory-row";
import { ProductDialog } from "./product-dialog";

const ALL_SUPPLIERS = "all";

interface InventoryScreenProps {
  items: InventoryItem[];
  suppliers: Supplier[];
  openCount: InventoryCount | null;
  countValue: CountValue;
  hasPastCounts: boolean;
  today: string;
  initialSearch: string;
  startsWithNewCount: boolean;
}

/** Every product with its best price, and a box to count it in while a count is open. */
export function InventoryScreen({
  items,
  suppliers,
  openCount,
  countValue,
  hasPastCounts,
  today,
  initialSearch,
  startsWithNewCount,
}: InventoryScreenProps) {
  const [search, setSearch] = useState(initialSearch);
  const [supplierName, setSupplierName] = useState(ALL_SUPPLIERS);
  const [showsOnlyUncounted, setShowsOnlyUncounted] = useState(false);
  /** The product in the dialog: "new" to add one, or null while it is closed. */
  const [editedProduct, setEditedProduct] = useState<Product | "new" | null>(null);

  const searchTerm = normalizeText(search);
  const visibleItems = items.filter(
    (item) =>
      item.searchText.includes(searchTerm) &&
      (supplierName === ALL_SUPPLIERS || item.supplierNames.includes(supplierName)) &&
      !(openCount && showsOnlyUncounted && item.countedQuantity !== null),
  );
  const trustedSuppliers = suppliers.filter((supplier) => supplier.isTrusted);

  return (
    <>
      <InventoryHeader
        openCount={openCount}
        value={countValue}
        hasPastCounts={hasPastCounts}
        today={today}
        startsWithNewCount={startsWithNewCount}
        onAddProduct={() => setEditedProduct("new")}
      />
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search items, codes, suppliers"
      />
      <FilterChips
        label="Supplier"
        chips={supplierChips(items, suppliers)}
        value={supplierName}
        onChange={setSupplierName}
      />
      {openCount && (
        <Button
          size="sm"
          variant={showsOnlyUncounted ? "default" : "secondary"}
          aria-pressed={showsOnlyUncounted}
          onClick={() => setShowsOnlyUncounted((current) => !current)}
          className="w-fit rounded-full"
        >
          Left to count
        </Button>
      )}
      {supplierName !== ALL_SUPPLIERS && (
        <ApproveSupplierNotice items={items} supplierName={supplierName} />
      )}

      <GroupedList
        groups={groupByCategory(visibleItems)}
        header={<InventoryListHeader isCounting={openCount !== null} />}
        emptyMessage={
          items.length === 0 ? "No products yet. Tap + Item to add one." : "Nothing matches that."
        }
        renderItem={(item) => (
          <InventoryRow
            key={item.product.id}
            item={item}
            isCounting={openCount !== null}
            assignableSuppliers={trustedSuppliers}
            onEdit={() => setEditedProduct(item.product)}
          />
        )}
      />

      {editedProduct && (
        <ProductDialog
          product={editedProduct === "new" ? null : editedProduct}
          categories={[...new Set(items.map((item) => item.category))].sort()}
          supplierNames={suppliers.map((supplier) => supplier.name)}
          onClose={() => setEditedProduct(null)}
        />
      )}
    </>
  );
}

/** Trusted suppliers always get a chip. Others only while something is bought from them. */
function supplierChips(items: InventoryItem[], suppliers: Supplier[]) {
  const names = new Set([
    ...suppliers.filter((supplier) => supplier.isTrusted).map((supplier) => supplier.name),
    ...items.flatMap((item) => item.supplierNames),
  ]);
  // "Made in house" isn't a supplier, so it goes at the end.
  const madeInHouse = names.delete(MADE_IN_HOUSE_LABEL) ? [MADE_IN_HOUSE_LABEL] : [];
  const sortedNames = [...names].sort((a, b) => a.localeCompare(b));
  return [
    { value: ALL_SUPPLIERS, label: "All" },
    ...[...sortedNames, ...madeInHouse].map((name) => ({ value: name, label: name })),
  ];
}

/** Offers to approve everything from one supplier at once. */
function ApproveSupplierNotice({
  items,
  supplierName,
}: {
  items: InventoryItem[];
  supplierName: string;
}) {
  const { run, isPending } = useKitchenAction();
  const pendingOffers = items
    .filter(({ product }) => !product.isMadeInHouse)
    .flatMap(({ product }) => product.offers)
    .filter((offer) => offer.supplier?.name === supplierName && !isOfferApproved(offer));
  if (pendingOffers.length === 0) return null;

  const approveAll = () =>
    run(
      () =>
        setOfferApprovals(
          pendingOffers.map((offer) => ({ offerId: offer.id, approval: "approved" as const })),
        ),
      {
        undo: () =>
          setOfferApprovals(
            pendingOffers.map((offer) => ({ offerId: offer.id, approval: offer.approval })),
          ),
      },
    );

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-card px-3.5 py-2 text-xs text-muted-foreground">
      {formatCount(
        pendingOffers.length,
        `${supplierName} item isn’t`,
        `${supplierName} items aren’t`,
      )}{" "}
      approved to order
      <Button size="sm" onClick={approveAll} disabled={isPending}>
        Approve all {pendingOffers.length}
      </Button>
    </div>
  );
}
