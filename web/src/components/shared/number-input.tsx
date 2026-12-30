"use client";

import { type ComponentProps, useState } from "react";

import { Input } from "@/components/ui/input";
import { formatNumber } from "@/domain/format";
import { parseNumber } from "@/domain/numbers";
import { cn } from "@/lib/utils";

interface NumberInputProps extends Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "defaultValue"
> {
  value: number | null;
  /** Called on every keystroke that makes a readable number. For values that update live. */
  onValueChange?: (value: number) => void;
  /** Called once when the person leaves the box, if they typed something. Null means blank. */
  onCommit?: (value: number | null) => void;
}

/**
 * A number box that shows a neatly rounded value, but never rewrites what someone is in the
 * middle of typing. It accepts fractions such as "1 1/2".
 */
export function NumberInput({
  value,
  onValueChange,
  onCommit,
  className,
  ...inputProps
}: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const finishEditing = () => {
    if (draft === null) return;
    setDraft(null);
    onCommit?.(parseNumber(draft));
  };

  return (
    <Input
      inputMode="decimal"
      autoComplete="off"
      {...inputProps}
      className={cn("text-right font-semibold tabular-nums", className)}
      value={draft ?? formatNumber(value)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        setDraft(event.target.value);
        const typed = parseNumber(event.target.value);
        if (typed !== null) onValueChange?.(typed);
      }}
      onBlur={finishEditing}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}
