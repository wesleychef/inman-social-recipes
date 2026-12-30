"use client";

import { type ComponentProps, type ReactNode, useId } from "react";

import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";

interface LabeledFieldProps {
  label: ReactNode;
  className?: string;
  /** Receives the id that ties the label to the control. */
  children: (id: string) => ReactNode;
}

/** A label above any control. */
export function LabeledField({ label, className, children }: LabeledFieldProps) {
  const id = useId();
  return (
    <Field className={cn("gap-1.5", className)}>
      <FieldLabel htmlFor={id} className="text-xs font-normal text-muted-foreground">
        {label}
      </FieldLabel>
      {children(id)}
    </Field>
  );
}

interface TextFieldProps extends Omit<ComponentProps<typeof Input>, "onChange" | "value"> {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function TextField({ label, value, onChange, className, ...inputProps }: TextFieldProps) {
  return (
    <LabeledField label={label} className={className}>
      {(id) => (
        <Input
          id={id}
          autoComplete="off"
          {...inputProps}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </LabeledField>
  );
}

interface SelectFieldProps<Value extends string> {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
  disabled?: boolean;
  className?: string;
}

export function SelectField<Value extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  className,
}: SelectFieldProps<Value>) {
  return (
    <LabeledField
      label={label}
      className={cn("*:data-[slot=native-select-wrapper]:w-full", className)}
    >
      {(id) => (
        <NativeSelect
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value as Value)}
        >
          {options.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </LabeledField>
  );
}

/** Turns a plain list into select options whose value and label are the same. */
export function toOptions(values: Iterable<string>): { value: string; label: string }[] {
  return [...new Set(values)].map((value) => ({ value, label: value }));
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}
