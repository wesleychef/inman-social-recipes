"use client";

import { useState } from "react";

import { SelectField, TextField } from "@/components/shared/form-fields";
import {
  cupWeightForDisplay,
  describeSize,
  EACH_SIZE_FORMAT_LABELS,
  eachSizeForDisplay,
  eachSizeFormatFor,
  pickProductSize,
  setCupWeight,
  setEachSize,
  type SizedProduct,
  WEIGHT_SOURCE_LABELS,
} from "@/domain/product-size";
import {
  type CupWeightUnit,
  EACH_SIZE_FORMATS,
  type EachSizeFormat,
  type ProductSize,
  type WeightSource,
} from "@/domain/types";

const EACH_SIZE_OPTIONS = EACH_SIZE_FORMATS.map((format) => ({
  value: format,
  label: EACH_SIZE_FORMAT_LABELS[format],
}));
const CUP_WEIGHT_OPTIONS: { value: CupWeightUnit; label: string }[] = [
  { value: "oz", label: "ounces" },
  { value: "g", label: "grams" },
];

interface ProductSizeFieldsProps {
  product: SizedProduct;
  onChange: (size: ProductSize) => void;
}

/**
 * How big one piece is and what a cup weighs. Changing "counted as" rewrites the same size
 * in the new format instead of changing it.
 */
export function ProductSizeFields({ product, onChange }: ProductSizeFieldsProps) {
  const eachFormat = eachSizeFormatFor(product);
  const [eachText, setEachText] = useState(() => toText(eachSizeForDisplay(product, eachFormat)));
  const [cupText, setCupText] = useState(() => toText(cupWeightForDisplay(product)));

  const changeEachText = (text: string) => {
    const next = setEachSize(product, text, eachFormat);
    setEachText(text);
    // "8 fluid ounces each" can also fill in a cup weight when there wasn't one.
    if (next.gramsPerMl !== product.gramsPerMl) setCupText(toText(cupWeightForDisplay(next)));
    onChange(pickProductSize(next));
  };
  const changeEachFormat = (format: EachSizeFormat) => {
    setEachText(toText(eachSizeForDisplay(product, format)));
    onChange({ ...pickProductSize(product), eachSizeFormat: format });
  };
  const changeCupText = (text: string) => {
    setCupText(text);
    onChange(pickProductSize(setCupWeight(product, text, product.cupWeightUnit)));
  };
  const changeCupUnit = (cupWeightUnit: CupWeightUnit) => {
    const next = { ...product, cupWeightUnit };
    setCupText(toText(cupWeightForDisplay(next)));
    onChange(pickProductSize(next));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2.5">
        <TextField
          label="How many, or how big"
          inputMode="decimal"
          placeholder="Not set"
          value={eachText}
          onChange={changeEachText}
        />
        <SelectField
          label="Counted as"
          value={eachFormat}
          options={EACH_SIZE_OPTIONS}
          onChange={changeEachFormat}
        />
      </div>
      <WeightSourceNote source={product.eachWeightSource} />
      <div className="grid grid-cols-2 gap-2.5">
        <TextField
          label="One cup weighs"
          inputMode="decimal"
          placeholder="Not set"
          value={cupText}
          onChange={changeCupText}
        />
        <SelectField
          label="In"
          value={product.cupWeightUnit}
          options={CUP_WEIGHT_OPTIONS}
          onChange={changeCupUnit}
        />
      </div>
      <WeightSourceNote source={product.cupWeightSource} />
      <p className="rounded-lg bg-muted px-3 py-2 text-xs">
        {describeSize(product) || "Fill in either one and the prices are worked out."}
      </p>
    </div>
  );
}

function toText(value: number | null): string {
  return value === null ? "" : String(value);
}

function WeightSourceNote({ source }: { source: WeightSource | null }) {
  if (!source) return null;
  return <p className="text-xs text-muted-foreground">{WEIGHT_SOURCE_LABELS[source]}</p>;
}
