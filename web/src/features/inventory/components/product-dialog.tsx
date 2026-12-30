"use client";

import { type FormEvent, useId, useState } from "react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormError, LabeledField, SelectField, TextField } from "@/components/shared/form-fields";
import { UnitSelect } from "@/components/shared/unit-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/domain/format";
import { parseNumber } from "@/domain/numbers";
import { pickProductSize, UNKNOWN_SIZE } from "@/domain/product-size";
import { isOfferApproved } from "@/domain/products";
import type { OfferApproval, Product, ProductSize, SupplierOffer } from "@/domain/types";
import { type Unit, UNITS } from "@/domain/units";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { deleteProduct, saveProduct, setProductArchived } from "../product-actions";
import { INCOMPLETE_OFFER_MESSAGE, type OfferInput } from "../product-input";
import { ProductSizeFields } from "./product-size-fields";

const UNIT_OPTIONS = Object.entries(UNITS).map(([unit, { label }]) => ({
  value: unit as Unit,
  label,
}));

/** An offer while it is being typed. */
interface OfferDraft {
  key: string;
  /** Null for a supplier that was just added. */
  id: string | null;
  supplierName: string;
  packQuantity: string;
  packUnit: Unit;
  price: string;
  approval: OfferApproval;
  isApproved: boolean;
}

function toOfferDraft(offer: SupplierOffer): OfferDraft {
  return {
    key: offer.id,
    id: offer.id,
    supplierName: offer.supplier?.name ?? "",
    packQuantity: String(offer.packQuantity),
    packUnit: offer.packUnit,
    price: formatNumber(offer.price),
    approval: offer.approval,
    isApproved: isOfferApproved(offer),
  };
}

function createOfferDraft(packUnit: Unit, isApproved: boolean): OfferDraft {
  return {
    key: crypto.randomUUID(),
    id: null,
    supplierName: "",
    packQuantity: "",
    packUnit,
    price: "",
    approval: isApproved ? "approved" : "rejected",
    isApproved,
  };
}

/** Blank numbers become NaN, which the rules reject with a message people understand. */
function toOfferInput(draft: OfferDraft): OfferInput {
  return {
    id: draft.id,
    supplierName: draft.supplierName,
    packQuantity: parseNumber(draft.packQuantity) ?? Number.NaN,
    packUnit: draft.packUnit,
    price: parseNumber(draft.price) ?? Number.NaN,
    approval: draft.approval,
  };
}

interface ProductDialogProps {
  /** Null to add a new product. */
  product: Product | null;
  categories: string[];
  supplierNames: string[];
  onClose: () => void;
}

/** Everything about one product: how it is counted, its size and what suppliers charge. */
export function ProductDialog({ product, categories, supplierNames, onClose }: ProductDialogProps) {
  const { run, isPending } = useKitchenAction();
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [stockUnit, setStockUnit] = useState<Unit>(product?.stockUnit ?? "lb");
  const [isMadeInHouse, setIsMadeInHouse] = useState(product?.isMadeInHouse ?? false);
  const [size, setSize] = useState<ProductSize>(() => pickProductSize(product ?? UNKNOWN_SIZE));
  const [offers, setOffers] = useState<OfferDraft[]>(
    () => product?.offers.map(toOfferDraft) ?? [createOfferDraft("lb", true)],
  );
  const [error, setError] = useState<string | null>(null);
  const categoryListId = useId();
  const supplierListId = useId();
  const madeInHouseId = useId();

  const updateOffer = (key: string, changes: Partial<OfferDraft>) =>
    setOffers((current) =>
      current.map((offer) => (offer.key === key ? { ...offer, ...changes } : offer)),
    );

  const save = (event: FormEvent) => {
    event.preventDefault();
    const isMissingSupplier = offers.some(
      ({ id, supplierName }) => id === null && supplierName.trim() === "",
    );
    if (isMissingSupplier && !isMadeInHouse) {
      setError(INCOMPLETE_OFFER_MESSAGE);
      return;
    }
    const input = {
      ...size,
      name,
      category,
      stockUnit,
      isMadeInHouse,
      offers: offers.map(toOfferInput),
    };
    run(() => saveProduct(input, product?.id ?? null), {
      onSuccess: onClose,
      onError: setError,
    });
  };
  const archive = (id: string) =>
    run(() => setProductArchived(id, true), {
      undo: () => setProductArchived(id, false),
      onSuccess: onClose,
      onError: setError,
    });

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={save} className="flex flex-col gap-3.5">
          <DialogHeader>
            <DialogTitle>{product ? "Edit product" : "New product"}</DialogTitle>
            <DialogDescription>How it is counted, and what it costs.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Name" value={name} onChange={setName} />
            <TextField
              label="Category"
              list={categoryListId}
              value={category}
              onChange={setCategory}
            />
            <SelectField
              label="Stock unit"
              value={stockUnit}
              options={UNIT_OPTIONS}
              onChange={setStockUnit}
            />
          </div>
          <datalist id={categoryListId}>
            {categories.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>

          <h3 className="font-semibold">Size and count</h3>
          <ProductSizeFields
            product={{ ...size, stockUnit, offers: product?.offers ?? [] }}
            onChange={setSize}
          />

          <div className="flex items-center gap-2.5">
            <Checkbox
              id={madeInHouseId}
              checked={isMadeInHouse}
              onCheckedChange={(checked) => setIsMadeInHouse(checked === true)}
            />
            <label htmlFor={madeInHouseId}>We make this in house. Count it, don’t order it</label>
          </div>

          <h3 className="font-semibold">{isMadeInHouse ? "Cost" : "Supplier prices"}</h3>
          <datalist id={supplierListId}>
            {supplierNames.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
          <div className="divide-y">
            {offers.map((offer) => (
              <OfferFields
                key={offer.key}
                offer={offer}
                supplierListId={supplierListId}
                onChange={(changes) => updateOffer(offer.key, changes)}
                onRemove={() =>
                  setOffers((current) => current.filter(({ key }) => key !== offer.key))
                }
              />
            ))}
          </div>
          <Button
            type="button"
            variant="link"
            className="w-fit p-0 font-semibold text-link"
            onClick={() => setOffers((current) => [...current, createOfferDraft(stockUnit, false)])}
          >
            Add supplier
          </Button>

          {product && (
            <Button
              type="button"
              variant="secondary"
              disabled={isPending}
              onClick={() => archive(product.id)}
            >
              Not using this anymore
            </Button>
          )}
          <FormError message={error} />
          <DialogFooter>
            {product && (
              <DeleteProductButton product={product} onDeleted={onClose} onError={setError} />
            )}
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={isPending}>{isPending ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface OfferFieldsProps {
  offer: OfferDraft;
  supplierListId: string;
  onChange: (changes: Partial<OfferDraft>) => void;
  onRemove: () => void;
}

function OfferFields({ offer, supplierListId, onChange, onRemove }: OfferFieldsProps) {
  const approvedId = useId();
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 py-3">
      <TextField
        label="Supplier"
        list={supplierListId}
        className="col-span-full"
        value={offer.supplierName}
        onChange={(supplierName) => onChange({ supplierName })}
      />
      <TextField
        label="Pack size"
        inputMode="decimal"
        value={offer.packQuantity}
        onChange={(packQuantity) => onChange({ packQuantity })}
      />
      <UnitSelect
        aria-label="Pack unit"
        value={offer.packUnit}
        onChange={(packUnit) => onChange({ packUnit })}
      />
      <LabeledField label="Pack price, $">
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            value={offer.price}
            onChange={(event) => onChange({ price: event.target.value })}
          />
        )}
      </LabeledField>
      <div className="col-span-2 flex items-center gap-2.5">
        <Checkbox
          id={approvedId}
          checked={offer.isApproved}
          onCheckedChange={(checked) =>
            onChange({
              isApproved: checked === true,
              approval: checked === true ? "approved" : "rejected",
            })
          }
        />
        <label htmlFor={approvedId}>Approved by me</label>
      </div>
      <Button
        type="button"
        variant="link"
        className="justify-self-end p-0 text-destructive"
        onClick={onRemove}
      >
        Remove
      </Button>
    </div>
  );
}

function DeleteProductButton({
  product,
  onDeleted,
  onError,
}: {
  product: Product;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const { run, isPending } = useKitchenAction();
  return (
    <ConfirmDialog
      trigger={
        <Button
          type="button"
          variant="ghost"
          className="text-destructive sm:mr-auto"
          disabled={isPending}
        >
          Delete
        </Button>
      }
      title={`Delete ${product.name}?`}
      description="Its prices go with it. To keep them, use “Not using this anymore” instead."
      cancelLabel="Keep it"
      confirmLabel="Delete product"
      onConfirm={() => run(() => deleteProduct(product.id), { onSuccess: onDeleted, onError })}
    />
  );
}
