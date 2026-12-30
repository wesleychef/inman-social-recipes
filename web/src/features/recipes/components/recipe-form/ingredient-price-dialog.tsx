"use client";

import { type FormEvent, useState } from "react";

import { FormError, SelectField, TextField, toOptions } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatAmount, formatMoney, formatNumber } from "@/domain/format";
import { parsePositiveNumber } from "@/domain/numbers";
import { pickProductSize, UNKNOWN_SIZE } from "@/domain/product-size";
import { findCostingOffer } from "@/domain/products";
import { recipeOnlyPricedItem } from "@/domain/recipe-costing";
import type { Product, RecipeOnlyPricing } from "@/domain/types";
import { type Unit, type UnitFamily, unitFamily, UNITS, unitLabel } from "@/domain/units";
import { saveProduct } from "@/features/inventory/product-actions";
import {
  type EnteredPrice,
  newProductInput,
  updateProductPrice,
} from "@/features/inventory/product-values";
import { ProductSizeFields } from "@/features/inventory/components/product-size-fields";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { useKitchenCatalog } from "../../kitchen-catalog";

const WHOLE_CASE = "case";
type PriceBasis = Unit | typeof WHOLE_CASE;

const PRICE_BASIS_OPTIONS: { value: PriceBasis; label: string }[] = [
  { value: "lb", label: "Pound" },
  { value: "oz", label: "Ounce" },
  { value: "ea", label: "Each" },
  { value: "gal", label: "Gallon" },
  { value: "qt", label: "Quart" },
  { value: "pt", label: "Pint" },
  { value: "cup", label: "Cup" },
  { value: "floz", label: "Fluid ounce" },
  { value: "l", label: "Liter" },
  { value: "kg", label: "Kilogram" },
  { value: WHOLE_CASE, label: "Case or pack" },
];
const UNIT_OPTIONS = Object.entries(UNITS).map(([unit, { label }]) => ({
  value: unit as Unit,
  label,
}));
const DEFAULT_CATEGORY = "Other";
/** Recipes measure in ounces and cups, but suppliers price by the pound and quart. */
const USUAL_PRICE_UNITS: Record<UnitFamily, Unit> = { mass: "lb", volume: "qt", count: "ea" };

/** What the dialog starts with: an inventory item, a recipe-only price, or just a name. */
export interface PriceDialogStart {
  name: string;
  unit: Unit;
  product: Product | null;
  recipeOnlyPricing: RecipeOnlyPricing | null;
}

interface IngredientPriceDialogProps {
  start: PriceDialogStart;
  onUseProduct: (product: Product) => void;
  onUseForThisRecipe: (name: string, pricing: RecipeOnlyPricing) => void;
  onClose: () => void;
}

interface PriceFormValues {
  name: string;
  category: string;
  supplierName: string;
  price: string;
  basis: PriceBasis;
  packQuantity: string;
  packUnit: Unit;
}

function initialValues({
  name,
  unit,
  product,
  recipeOnlyPricing,
}: PriceDialogStart): PriceFormValues {
  const offer = product && findCostingOffer(product);
  const known = offer ?? recipeOnlyPricing;
  const packUnit = known?.packUnit ?? product?.stockUnit ?? USUAL_PRICE_UNITS[unitFamily(unit)];
  const isCase = known !== null && known.packQuantity !== 1;
  const isBasisUnit = PRICE_BASIS_OPTIONS.some(({ value }) => value === packUnit);
  return {
    name: product?.name ?? name,
    category: product?.category ?? recipeOnlyPricing?.category ?? DEFAULT_CATEGORY,
    supplierName: offer?.supplier?.name ?? recipeOnlyPricing?.supplierName ?? "",
    price: formatNumber(known?.price),
    basis: isCase || !isBasisUnit ? WHOLE_CASE : packUnit,
    packQuantity: known ? String(known.packQuantity) : "",
    packUnit,
  };
}

/** Sets a price for an ingredient, for the whole inventory or for this recipe only. */
export function IngredientPriceDialog({
  start,
  onUseProduct,
  onUseForThisRecipe,
  onClose,
}: IngredientPriceDialogProps) {
  const { kitchen, addProduct } = useKitchenCatalog();
  const { run, isPending } = useKitchenAction();
  const { product } = start;

  const [values, setValues] = useState(() => initialValues(start));
  const [size, setSize] = useState(() =>
    pickProductSize(product ?? start.recipeOnlyPricing ?? UNKNOWN_SIZE),
  );
  const [error, setError] = useState<string | null>(null);
  const update = (changes: Partial<PriceFormValues>) => {
    setValues((current) => ({ ...current, ...changes }));
    setError(null);
  };

  const isCase = values.basis === WHOLE_CASE;
  const price = parsePositiveNumber(values.price);
  const packQuantity = isCase ? parsePositiveNumber(values.packQuantity) : 1;
  const packUnit = values.basis === WHOLE_CASE ? values.packUnit : values.basis;

  const readPrice = (): EnteredPrice | null => {
    const { name, category, supplierName } = values;
    if (!name.trim()) setError("Give it a name.");
    else if (price === null) setError("Enter the price.");
    else if (packQuantity === null) setError("Enter how much is in the case or pack.");
    else {
      return { name: name.trim(), category, supplierName, price, packQuantity, packUnit, size };
    }
    return null;
  };

  const saveToInventory = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const entered = readPrice();
    if (!entered) return;

    const result = product
      ? updateProductPrice(product, entered)
      : { input: newProductInput(entered) };
    if ("error" in result) {
      setError(result.error);
      return;
    }
    run(() => saveProduct(result.input, product?.id ?? null), {
      onError: setError,
      onSuccess: ({ product: saved }) => {
        addProduct(saved);
        onUseProduct(saved);
      },
    });
  };

  const useForThisRecipe = () => {
    const entered = readPrice();
    if (!entered) return;
    const { name, supplierName, category } = entered;
    onUseForThisRecipe(name, {
      ...size,
      price: entered.price,
      packQuantity: entered.packQuantity,
      packUnit,
      category,
      supplierName: supplierName || null,
    });
  };

  const products = Object.values(kitchen.products);
  const supplierNames = products.flatMap(({ offers }) =>
    offers.flatMap(({ supplier }) => supplier?.name ?? []),
  );
  const categories = [...products.map(({ category }) => category), values.category].sort();
  const pricedItem = recipeOnlyPricedItem(values.name, {
    ...size,
    price: price ?? 0,
    packQuantity: packQuantity ?? 1,
    packUnit,
    category: values.category,
    supplierName: null,
  });

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={saveToInventory} className="flex flex-col gap-3">
          <DialogHeader>
            <DialogTitle>{product ? "Edit ingredient" : "New ingredient"}</DialogTitle>
            <DialogDescription>
              Save it for every recipe, or use the price in this recipe only.
            </DialogDescription>
          </DialogHeader>
          <TextField label="Name" value={values.name} onChange={(name) => update({ name })} />
          <div className="grid grid-cols-2 gap-2.5">
            <TextField
              label="Price, $"
              inputMode="decimal"
              placeholder="0.00"
              autoFocus
              value={values.price}
              onChange={(text) => update({ price: text })}
            />
            <SelectField
              label="Price is per"
              value={values.basis}
              options={PRICE_BASIS_OPTIONS}
              onChange={(basis) => update({ basis })}
            />
            {isCase && (
              <>
                <TextField
                  label="How much is in it"
                  inputMode="decimal"
                  placeholder="24"
                  value={values.packQuantity}
                  onChange={(text) => update({ packQuantity: text })}
                />
                <SelectField
                  label="Measured in"
                  value={values.packUnit}
                  options={UNIT_OPTIONS}
                  onChange={(unit) => update({ packUnit: unit })}
                />
              </>
            )}
            <SelectField
              label="Supplier"
              value={values.supplierName}
              options={[
                { value: "", label: "Not sure" },
                ...toOptions([...supplierNames, values.supplierName].filter(Boolean).sort()),
              ]}
              onChange={(supplierName) => update({ supplierName })}
            />
            <SelectField
              label="Category"
              value={values.category}
              options={toOptions([...categories, DEFAULT_CATEGORY])}
              onChange={(category) => update({ category })}
            />
          </div>
          {isCase && price !== null && packQuantity !== null && (
            <p className="text-xs text-muted-foreground">
              {formatMoney(price)} for {formatAmount(packQuantity, packUnit)} is{" "}
              {formatMoney(price / packQuantity)} / {unitLabel(packUnit)}
            </p>
          )}
          <details>
            <summary className="cursor-pointer py-1 text-sm font-semibold text-link">
              Size and count: per pound, each, cup
            </summary>
            <div className="pt-2">
              <ProductSizeFields product={{ ...pricedItem, ...size }} onChange={setSize} />
            </div>
          </details>
          <FormError message={error} />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" variant="secondary" onClick={useForThisRecipe}>
              Just this recipe
            </Button>
            <Button disabled={isPending}>
              {product ? "Update inventory" : "Add to inventory"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
