"use client";

import { Field } from "@/components/forms/field";
import { FormDialog } from "@/components/data/form-dialog";
import { NumberInput, SelectField, TextInput } from "@/components/data/inputs";
import { Textarea } from "@/components/ui/textarea";
import { saveProduct } from "@/lib/actions/master-data";
import type { Product } from "@/lib/types";

const TYPE_OPTIONS = [
  { value: "finished", label: "Finished good" },
  { value: "component", label: "Component" },
  { value: "raw", label: "Raw material" },
];

function num(v: number | null | undefined) {
  return v === null || v === undefined ? "" : String(v);
}

export function ProductDialog({
  open,
  onOpenChange,
  product,
  currency,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  currency: string;
}) {
  const p = product;
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={p ? `Edit ${p.code}` : "Add product"}
      description="Costs and times use the units shown next to each field. Every planning method reads these values."
      action={saveProduct}
      submitLabel={p ? "Save changes" : "Add product"}
      className="sm:max-w-2xl"
    >
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <div className="grid gap-6">
            <input type="hidden" name="id" value={p?.id ?? ""} />

            <fieldset className="grid gap-4">
              <legend className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Identity</legend>
              <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
                <Field id="code" label="Code" error={e.code}>
                  <TextInput id="code" name="code" defaultValue={p?.code} placeholder="OC-200" invalid={!!e.code} className="font-mono" />
                </Field>
                <Field id="name" label="Name" error={e.name}>
                  <TextInput id="name" name="name" defaultValue={p?.name} placeholder="Office Chair" invalid={!!e.name} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="type" label="Type" error={e.type}>
                  <SelectField id="type" name="type" defaultValue={p?.type ?? "finished"} options={TYPE_OPTIONS} invalid={!!e.type} />
                </Field>
                <Field id="unit" label="Unit of measure" error={e.unit}>
                  <TextInput id="unit" name="unit" defaultValue={p?.unit ?? "pcs"} placeholder="pcs, kg, m" invalid={!!e.unit} />
                </Field>
              </div>
            </fieldset>

            <fieldset className="grid gap-4">
              <legend className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Costs</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="unit_cost" label="Unit cost" error={e.unit_cost} hint="Cost to make or buy one unit">
                  <NumberInput id="unit_cost" name="unit_cost" defaultValue={num(p?.unit_cost ?? 0)} unit={currency} invalid={!!e.unit_cost} />
                </Field>
                <Field id="setup_cost" label="Setup / ordering cost" error={e.setup_cost} hint="Per production run or order (S)">
                  <NumberInput id="setup_cost" name="setup_cost" defaultValue={num(p?.setup_cost ?? 0)} unit={currency} invalid={!!e.setup_cost} />
                </Field>
                <Field id="holding_cost_year" label="Holding cost" error={e.holding_cost_year} hint="Per unit per year (H)">
                  <NumberInput id="holding_cost_year" name="holding_cost_year" defaultValue={num(p?.holding_cost_year ?? 0)} unit={`${currency}/yr`} invalid={!!e.holding_cost_year} />
                </Field>
              </div>
            </fieldset>

            <fieldset className="grid gap-4">
              <legend className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Planning</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="lead_time_weeks" label="Lead time" error={e.lead_time_weeks} hint="Weeks from release to receipt">
                  <NumberInput id="lead_time_weeks" name="lead_time_weeks" inputMode="numeric" defaultValue={num(p?.lead_time_weeks ?? 0)} unit="weeks" invalid={!!e.lead_time_weeks} />
                </Field>
                <Field id="safety_stock" label="Safety stock" error={e.safety_stock} hint="Minimum stock to keep">
                  <NumberInput id="safety_stock" name="safety_stock" inputMode="numeric" defaultValue={num(p?.safety_stock ?? 0)} unit="units" invalid={!!e.safety_stock} />
                </Field>
                <Field id="opening_stock" label="Opening stock" error={e.opening_stock} hint="On hand at the start">
                  <NumberInput id="opening_stock" name="opening_stock" inputMode="numeric" defaultValue={num(p?.opening_stock ?? 0)} unit="units" invalid={!!e.opening_stock} />
                </Field>
                <Field id="weekly_capacity" label="Weekly capacity" optional error={e.weekly_capacity} hint="Leave empty for no limit">
                  <NumberInput id="weekly_capacity" name="weekly_capacity" inputMode="numeric" defaultValue={num(p?.weekly_capacity)} unit="units/wk" invalid={!!e.weekly_capacity} />
                </Field>
                <Field id="expected_scrap_rate" label="Expected scrap rate" error={e.expected_scrap_rate} hint="Used to size production orders">
                  <NumberInput
                    id="expected_scrap_rate"
                    name="expected_scrap_rate"
                    defaultValue={p ? String(Math.round(p.expected_scrap_rate * 10000) / 100) : "0"}
                    unit="%"
                    invalid={!!e.expected_scrap_rate}
                  />
                </Field>
              </div>
            </fieldset>

            <Field id="notes" label="Notes" optional error={e.notes}>
              <Textarea id="notes" name="notes" defaultValue={p?.notes ?? ""} rows={2} className="bg-card" />
            </Field>
          </div>
        );
      }}
    </FormDialog>
  );
}
