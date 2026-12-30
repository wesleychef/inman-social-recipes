"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export interface FilterChip<Value extends string> {
  value: Value;
  label: string;
}

interface FilterChipsProps<Value extends string> {
  label: string;
  chips: FilterChip<Value>[];
  value: Value;
  onChange: (value: Value) => void;
}

/** A row of rounded buttons where exactly one is on. Scrolls sideways on phones. */
export function FilterChips<Value extends string>({
  label,
  chips,
  value,
  onChange,
}: FilterChipsProps<Value>) {
  return (
    <ToggleGroup
      type="single"
      size="sm"
      spacing={2}
      aria-label={label}
      value={value}
      // Tapping the chip that is already on would send "", which means "nothing".
      onValueChange={(next) => next && onChange(next as Value)}
      className="max-w-full [scrollbar-width:none] justify-start overflow-x-auto py-0.5"
    >
      {chips.map((chip) => (
        <ToggleGroupItem
          key={chip.value}
          value={chip.value}
          className="rounded-full bg-card px-3.5 text-[13px] hover:bg-white hover:text-foreground data-[state=on]:bg-foreground data-[state=on]:text-white"
        >
          {chip.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
