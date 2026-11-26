"use client";

import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Text input for numbers, with an optional unit shown inside the field. */
export function NumberInput({
  unit,
  className,
  invalid,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { unit?: ReactNode; invalid?: boolean }) {
  return (
    <div className="relative">
      <Input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-invalid={invalid || undefined}
        className={cn("h-9 bg-card font-mono tabular", unit ? "pr-14" : undefined, className)}
        {...props}
      />
      {unit ? (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
          {unit}
        </span>
      ) : null}
    </div>
  );
}

export function TextInput({
  className,
  invalid,
  ...props
}: ComponentProps<"input"> & { invalid?: boolean }) {
  return <Input aria-invalid={invalid || undefined} className={cn("h-9 bg-card", className)} {...props} />;
}

export type Option = { value: string; label: ReactNode; hint?: ReactNode };

/** Select that submits with its form (Radix renders a hidden native select). */
export function SelectField({
  id,
  name,
  defaultValue,
  value,
  onValueChange,
  options,
  placeholder,
  invalid,
  disabled,
  className,
}: {
  id: string;
  name?: string;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  options: Option[];
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Select name={name} defaultValue={defaultValue} value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger id={id} aria-invalid={invalid || undefined} className={cn("h-9 w-full bg-card", className)}>
        <SelectValue placeholder={placeholder ?? "Choose…"} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
            {o.hint ? <span className="ml-1 text-muted-foreground">{o.hint}</span> : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
