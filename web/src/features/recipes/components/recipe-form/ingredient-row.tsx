"use client";

import { useEffect, useRef, useState } from "react";

import { UnitSelect } from "@/components/shared/unit-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/domain/format";
import {
  findExactIngredient,
  parseIngredientText,
  suggestIngredientName,
} from "@/domain/ingredient-search";
import { parsePositiveNumber } from "@/domain/numbers";
import {
  costIngredient,
  findPricedItem,
  type PricedItem,
  recipeOnlyPricedItem,
} from "@/domain/recipe-costing";
import {
  findYieldsForProduct,
  priceAfterTrim,
  resolveTrimYield,
  shouldAskForYield,
  yieldPercentLabel,
} from "@/domain/trim-yields";
import type { IngredientItem, Kitchen, Product, TrimYieldChoice } from "@/domain/types";
import { convertQuantity, type Unit, unitLabel } from "@/domain/units";
import { cn } from "@/lib/utils";

import { type IngredientChoice, ingredientPriceText } from "../../ingredient-options";
import { useKitchenCatalog } from "../../kitchen-catalog";
import type { IngredientDraft } from "../../recipe-draft";
import { TrimYieldDialog } from "../trim-yield-dialog";
import { IngredientCombobox } from "./ingredient-combobox";
import { IngredientPriceDialog } from "./ingredient-price-dialog";

interface IngredientRowProps {
  row: IngredientDraft;
  recipeId: string | null;
  isInvalid: boolean;
  /** Scrolls to this row and puts the cursor in it, for "edit this ingredient" links. */
  shouldFocus: boolean;
  onChange: (changes: Partial<IngredientDraft>) => void;
  onRemove: () => void;
  /** Opens the editor for a new sub recipe that will go in this row. */
  onMakeSubRecipe: (name: string) => void;
}

/** One ingredient in the form: what it is, its yield, how much, and what that costs. */
export function IngredientRow({
  row,
  recipeId,
  isInvalid,
  shouldFocus,
  onChange,
  onRemove,
  onMakeSubRecipe,
}: IngredientRowProps) {
  const { kitchen } = useKitchenCatalog();
  const [openDialog, setOpenDialog] = useState<"yield" | "price" | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shouldFocus || isInvalid) rowRef.current?.scrollIntoView({ block: "center" });
  }, [shouldFocus, isInvalid]);

  const product = rowProduct(kitchen, row);
  const asksForYield =
    product !== null &&
    (row.trimYield !== null ||
      row.item?.type === "recipeOnly" ||
      shouldAskForYield(product, kitchen.yieldFoods));
  const canSetPrice = row.item?.type !== "subRecipe" && row.text.trim() !== "";
  const note = describeRow(kitchen, row, recipeId);

  /** Links the row to something, taking the amount from "2 cups flour" if one was typed. */
  const link = (item: IngredientItem, trimYield: TrimYieldChoice | null) => {
    const typed = parseIngredientText(row.text);
    const quantity = typed.quantity === null ? row.quantity : String(typed.quantity);
    const unit = typed.unit ?? chooseUnit(kitchen, item, row, typed.quantity !== null);
    onChange({ item, trimYield, quantity, unit, text: itemName(kitchen, item) });

    const linkedProduct = item.type === "product" ? kitchen.products[item.productId] : null;
    const hasYields =
      linkedProduct && findYieldsForProduct(linkedProduct, kitchen.yieldFoods).length > 0;
    if (hasYields && !trimYield) setOpenDialog("yield");
  };

  const handleChoice = (choice: IngredientChoice) => {
    switch (choice.type) {
      case "match":
        link(choice.item, choice.trimYield);
        break;
      case "unpriced":
        link({ type: "unpriced", name: choice.name }, null);
        break;
      case "newProduct":
        setOpenDialog("price");
        break;
      case "newSubRecipe":
        onMakeSubRecipe(choice.name);
        break;
    }
  };

  /** Typing the exact name of one item is as good as tapping it. Anything less isn't. */
  const linkExactName = () => {
    if (row.item || openDialog) return;
    const { name } = parseIngredientText(row.text);
    const exact = name ? findExactIngredient(kitchen, name, recipeId) : null;
    if (exact) link(exact.item, null);
  };

  const finishPricing = (item: IngredientItem, name: string, fallbackUnit: Unit) => {
    const typed = parseIngredientText(row.text);
    onChange({
      item,
      text: name,
      // A new item keeps the amount typed with it. An existing one keeps what was there.
      ...(!row.item && {
        quantity: typed.quantity === null ? row.quantity : String(typed.quantity),
        unit: typed.unit ?? fallbackUnit,
      }),
    });
    setOpenDialog(null);
  };

  return (
    <div
      ref={rowRef}
      className={cn("flex flex-col gap-2 py-3", shouldFocus && "-mx-2 rounded-lg bg-muted px-2")}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <IngredientCombobox
            kitchen={kitchen}
            recipeId={recipeId}
            text={row.text}
            isInvalid={isInvalid}
            autoFocus={shouldFocus}
            onTextChange={(text) => onChange({ text, item: null, trimYield: null })}
            onChoose={handleChoice}
            onLeave={linkExactName}
          />
        </div>
        {asksForYield && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setOpenDialog("yield")}
            className="shrink-0 tabular-nums"
          >
            {yieldPercentLabel(resolveTrimYield(kitchen.trimYields, row.trimYield))}
          </Button>
        )}
      </div>

      {note && (
        <div className="flex items-start justify-between gap-3 text-xs">
          <span className={note.isProblem ? "text-destructive" : "text-muted-foreground"}>
            {note.text}
          </span>
          {canSetPrice && (
            <Button
              type="button"
              variant="link"
              onClick={() => setOpenDialog("price")}
              className="h-auto p-0 text-xs font-semibold text-link"
            >
              {product ? "Edit" : "Add price"}
            </Button>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        <Input
          inputMode="decimal"
          autoComplete="off"
          aria-label="Quantity"
          placeholder="Qty"
          value={row.quantity}
          onChange={(event) => onChange({ quantity: event.target.value })}
          className="w-24"
        />
        <UnitSelect aria-label="Unit" value={row.unit} onChange={(unit) => onChange({ unit })} />
        <Button
          type="button"
          variant="link"
          onClick={onRemove}
          className="ml-auto text-destructive"
        >
          Remove
        </Button>
      </div>

      {openDialog === "yield" && product && (
        <TrimYieldDialog
          kitchen={kitchen}
          product={product}
          value={row.trimYield}
          describeCost={(percent) => trimmedPrice(product, percent)}
          onSelect={(trimYield) => onChange({ trimYield })}
          onClose={() => setOpenDialog(null)}
        />
      )}
      {openDialog === "price" && (
        <IngredientPriceDialog
          start={{
            name: parseIngredientText(row.text).name,
            unit: parseIngredientText(row.text).unit ?? row.unit,
            product: inventoryProduct(kitchen, row.item),
            recipeOnlyPricing: row.item?.type === "recipeOnly" ? row.item.pricing : null,
          }}
          onUseProduct={({ id, name, stockUnit }) =>
            finishPricing({ type: "product", productId: id }, name, stockUnit)
          }
          onUseForThisRecipe={(name, pricing) =>
            finishPricing({ type: "recipeOnly", name, pricing }, name, pricing.packUnit)
          }
          onClose={() => setOpenDialog(null)}
        />
      )}
    </div>
  );
}

function inventoryProduct(kitchen: Kitchen, item: IngredientItem | null): Product | null {
  return item?.type === "product" ? (kitchen.products[item.productId] ?? null) : null;
}

function rowProduct(kitchen: Kitchen, { item }: IngredientDraft): PricedItem | null {
  if (item?.type === "recipeOnly") return recipeOnlyPricedItem(item.name, item.pricing);
  return inventoryProduct(kitchen, item);
}

function itemName(kitchen: Kitchen, item: IngredientItem): string {
  if (item.type === "product") return kitchen.products[item.productId]?.name ?? "";
  if (item.type === "subRecipe") return kitchen.recipes[item.recipeId]?.name ?? "";
  return item.name;
}

/** Keeps the row's unit if it still makes sense for the new item, else uses the item's own. */
function chooseUnit(
  kitchen: Kitchen,
  item: IngredientItem,
  row: IngredientDraft,
  typedAnAmount: boolean,
): Unit {
  const ownUnit = itemUnit(kitchen, item);
  if (!ownUnit) return row.unit;
  const weights = item.type === "product" ? kitchen.products[item.productId] : undefined;
  const isConvertible = convertQuantity(1, row.unit, ownUnit, weights) !== null;
  const hasAmount = parsePositiveNumber(row.quantity) !== null && !typedAnAmount;
  return hasAmount && isConvertible ? row.unit : ownUnit;
}

function itemUnit(kitchen: Kitchen, item: IngredientItem): Unit | null {
  if (item.type === "product") return kitchen.products[item.productId]?.stockUnit ?? null;
  if (item.type === "subRecipe") return kitchen.recipes[item.recipeId]?.batchUnit ?? null;
  return null;
}

function trimmedPrice(product: PricedItem, percent: number): string {
  const price = priceAfterTrim(product, percent);
  return price === null ? "" : `${formatMoney(price)} / ${unitLabel(product.stockUnit)}`;
}

interface RowNote {
  text: string;
  isProblem: boolean;
}

/** The line under the box: the price and cost, or what still needs doing. */
function describeRow(
  kitchen: Kitchen,
  row: IngredientDraft,
  recipeId: string | null,
): RowNote | null {
  const { item } = row;
  if (row.text.trim() === "") return null;
  if (!item) {
    const { name } = parseIngredientText(row.text);
    const suggestion = suggestIngredientName(kitchen, name, recipeId);
    return suggestion
      ? {
          text: `Not linked. Did you mean “${suggestion}”? Tap the name to choose`,
          isProblem: true,
        }
      : { text: "Not in inventory, no price", isProblem: false };
  }
  if (item.type === "unpriced") return { text: "No price", isProblem: false };

  const price =
    item.type === "recipeOnly"
      ? `${formatMoney(item.pricing.price / item.pricing.packQuantity)} / ${unitLabel(item.pricing.packUnit)}, this recipe only`
      : ingredientPriceText(kitchen, item);
  const quantity = parsePositiveNumber(row.quantity);
  if (!quantity) return { text: price, isProblem: false };

  const ingredient = { item, quantity, unit: row.unit, trimYield: row.trimYield };
  const { cost } = costIngredient(kitchen, ingredient);
  if (cost !== null) {
    return { text: `${price}. This much costs ${formatMoney(cost)}`, isProblem: false };
  }
  const pricedItem = findPricedItem(kitchen, ingredient);
  if (pricedItem && pricedItem.offers.length === 0) {
    return { text: "No price yet. Tap Edit to add one", isProblem: false };
  }
  const soldBy = unitLabel(pricedItem?.stockUnit ?? itemUnit(kitchen, item) ?? row.unit);
  return {
    text: `Sold by the ${soldBy}, so it can’t price ${unitLabel(row.unit)}. Change the unit, or tap Edit to set its size`,
    isProblem: true,
  };
}
