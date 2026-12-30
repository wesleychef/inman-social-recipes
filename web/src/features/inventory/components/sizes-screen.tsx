"use client";

import { useState } from "react";

import { FilterChips } from "@/components/shared/filter-chips";
import { GroupedList } from "@/components/shared/lists";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { pickProductSize, type SizeStatus } from "@/domain/product-size";
import { groupByCategory } from "@/domain/products";
import { normalizeText } from "@/domain/text";
import type { Product } from "@/domain/types";
import { useKitchenAction } from "@/hooks/use-kitchen-action";
import { cn } from "@/lib/utils";

import type { SizeItem } from "../inventory-item";
import { setProductSize } from "../product-actions";
import { ProductSizeFields } from "./product-size-fields";

type SizeFilter = "all" | Extract<SizeStatus, "check" | "missing">;

const STATUS_LABELS: Record<SizeStatus, string> = { check: "Check", missing: "Set", set: "Edit" };

/** Every product's size, with the ones that are missing or only estimated easy to find. */
export function SizesScreen({ items }: { items: SizeItem[] }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<SizeFilter>("all");
  const [editedProduct, setEditedProduct] = useState<Product | null>(null);

  const countOf = (status: SizeStatus) => items.filter((item) => item.status === status).length;
  const searchTerm = normalizeText(search);
  const visibleItems = items.filter(
    (item) => item.searchText.includes(searchTerm) && (filter === "all" || item.status === filter),
  );

  return (
    <>
      <SearchField value={search} onChange={setSearch} placeholder="Search items" />
      <FilterChips
        label="Show"
        value={filter}
        onChange={setFilter}
        chips={[
          { value: "all", label: "All" },
          { value: "check", label: `To check (${countOf("check")})` },
          { value: "missing", label: `Not set (${countOf("missing")})` },
        ]}
      />
      <GroupedList
        groups={groupByCategory(visibleItems)}
        emptyMessage="Nothing here."
        renderItem={(item) => (
          <button
            key={item.product.id}
            type="button"
            onClick={() => setEditedProduct(item.product)}
            className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left hover:bg-muted"
          >
            <span>
              <strong className="font-semibold">{item.product.name}</strong>
              <span className="block text-xs text-muted-foreground">
                {item.description || "Not set"}
              </span>
            </span>
            <span
              className={cn(
                "text-sm font-semibold",
                item.status === "check" ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {STATUS_LABELS[item.status]}
            </span>
          </button>
        )}
      />
      {editedProduct && (
        <SizeDialog product={editedProduct} onClose={() => setEditedProduct(null)} />
      )}
    </>
  );
}

function SizeDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const { run, isPending } = useKitchenAction();
  const [size, setSize] = useState(() => pickProductSize(product));
  const save = () => {
    const previous = pickProductSize(product);
    run(() => setProductSize(product.id, size), {
      undo: () => setProductSize(product.id, previous),
      onSuccess: onClose,
    });
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Size and count</DialogTitle>
          <DialogDescription>{product.name}</DialogDescription>
        </DialogHeader>
        <ProductSizeFields product={{ ...product, ...size }} onChange={setSize} />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
