import type { ComponentProps } from "react";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ALL_UNITS, type Unit, unitLabel } from "@/domain/units";

interface UnitSelectProps extends Omit<ComponentProps<typeof NativeSelect>, "value" | "onChange"> {
  value: Unit;
  onChange: (unit: Unit) => void;
  units?: readonly Unit[];
}

export function UnitSelect({ value, onChange, units = ALL_UNITS, ...props }: UnitSelectProps) {
  return (
    <NativeSelect
      {...props}
      value={value}
      onChange={(event) => onChange(event.target.value as Unit)}
    >
      {units.map((unit) => (
        <NativeSelectOption key={unit} value={unit}>
          {unitLabel(unit)}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
