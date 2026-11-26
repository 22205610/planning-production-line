"use client";

import { Loader2Icon, TriangleAlertIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ActionForm } from "@/components/data/action-form";
import { NumberInput, TextInput } from "@/components/data/inputs";
import { SectionCard } from "@/components/data/section-card";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { clearWorkspace, deleteAccount, saveProfile, saveSettings } from "@/lib/actions/master-data";
import type { CurrentUser } from "@/lib/auth/dal";
import type { Settings } from "@/lib/types";

function Choice({
  name,
  defaultValue,
  options,
}: {
  name: string;
  defaultValue: string;
  options: { value: string; label: string; detail: string; recommended?: boolean }[];
}) {
  return (
    <RadioGroup name={name} defaultValue={defaultValue} className="grid gap-2">
      {options.map((o) => (
        <Label
          key={o.value}
          htmlFor={`${name}-${o.value}`}
          className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3 font-normal has-[button[data-state=checked]]:border-brand/60 has-[button[data-state=checked]]:bg-brand-soft/40"
        >
          <RadioGroupItem id={`${name}-${o.value}`} value={o.value} className="mt-0.5" />
          <span className="grid gap-0.5">
            <span className="text-sm font-medium">
              {o.label}
              {o.recommended ? <span className="ml-2 text-xs font-normal text-muted-foreground">Textbook standard</span> : null}
            </span>
            <span className="text-[13px] text-muted-foreground">{o.detail}</span>
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}

export function SettingsView({ user, settings }: { user: CurrentUser; settings: Settings }) {
  const [confirmText, setConfirmText] = useState("");
  const [clearing, startClear] = useTransition();
  const [deleteText, setDeleteText] = useState("");
  const [deleting, startDelete] = useTransition();

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="grid content-start gap-6">
        <SectionCard
          title="Planning conventions"
          description="Defaults follow Nahmias & Olsen and Silver, Pyke & Thomas, so results match textbook examples."
          bodyClassName="p-4"
        >
          <ActionForm action={saveSettings} submitLabel="Save planning settings">
            {(state) => {
              const e = state.fieldErrors ?? {};
              return (
                <div className="grid gap-6">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field id="currency" label="Currency" error={e.currency} hint="ISO code: USD, EUR, TRY">
                      <TextInput id="currency" name="currency" defaultValue={settings.currency} maxLength={3} className="font-mono uppercase" invalid={!!e.currency} />
                    </Field>
                    <Field id="weeks_per_year" label="Weeks per year" error={e.weeks_per_year} hint="Converts H per year to per week">
                      <NumberInput id="weeks_per_year" name="weeks_per_year" inputMode="numeric" defaultValue={String(settings.weeks_per_year)} invalid={!!e.weeks_per_year} />
                    </Field>
                    <Field id="working_days_per_week" label="Working days per week" error={e.working_days_per_week} hint="Default for new work stations">
                      <NumberInput id="working_days_per_week" name="working_days_per_week" inputMode="numeric" defaultValue={String(settings.working_days_per_week)} invalid={!!e.working_days_per_week} />
                    </Field>
                  </div>

                  <div className="grid gap-2">
                    <p className="text-sm font-medium">Holding cost is charged on</p>
                    <Choice
                      name="holding_cost_basis"
                      defaultValue={settings.holding_cost_basis}
                      options={[
                        { value: "ending", label: "Ending inventory of each week", detail: "Holding = Σ ending stock × H ÷ weeks per year. Used by Silver-Meal, Wagner-Whitin and most MRP cost tables.", recommended: true },
                        { value: "average", label: "Average of opening and ending inventory", detail: "Holding = Σ (opening + ending) ÷ 2 × H ÷ weeks per year." },
                      ]}
                    />
                  </div>

                  <div className="grid gap-2">
                    <p className="text-sm font-medium">EOQ order quantity</p>
                    <Choice
                      name="eoq_rounding"
                      defaultValue={settings.eoq_rounding}
                      options={[
                        { value: "up", label: "Round Q* up to a whole unit", detail: "Never orders less than the economic quantity; cost is flat near Q*, so the effect is negligible.", recommended: true },
                        { value: "nearest", label: "Round Q* to the nearest whole unit", detail: "Closest to the exact formula value." },
                      ]}
                    />
                    <label htmlFor="eoq_use_multiples" className="mt-1 flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3">
                      <Switch id="eoq_use_multiples" name="eoq_use_multiples" defaultChecked={settings.eoq_use_multiples} className="mt-0.5" />
                      <span className="grid gap-0.5">
                        <span className="text-sm font-medium">Order multiples of Q* when the net requirement is larger</span>
                        <span className="text-[13px] text-muted-foreground">
                          On: order the smallest multiple of Q* that covers the requirement (fixed order quantity). Off: order max(Q*, net requirement).
                        </span>
                      </span>
                    </label>
                    <label htmlFor="eoq_cap_at_capacity" className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3">
                      <Switch id="eoq_cap_at_capacity" name="eoq_cap_at_capacity" defaultChecked={settings.eoq_cap_at_capacity} className="mt-0.5" />
                      <span className="grid gap-0.5">
                        <span className="text-sm font-medium">Cap EOQ orders at the weekly capacity</span>
                        <span className="text-[13px] text-muted-foreground">
                          On: an EOQ order larger than the product&apos;s weekly capacity is cut to the capacity, but never below that week&apos;s net
                          requirement (cutting further would cause a shortage). Off: orders stay at Q* and weeks above capacity are flagged.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="default_service_level" label="Target service level" error={e.default_service_level} hint="Chance of no stockout in a cycle; sets safety stock (z-value)">
                      <NumberInput id="default_service_level" name="default_service_level" defaultValue={String(Math.round(settings.default_service_level * 10000) / 100)} unit="%" invalid={!!e.default_service_level} />
                    </Field>
                    <Field id="forecast_holdout_share" label="Forecast test share" error={e.forecast_holdout_share} hint="Share of history held back to test forecast accuracy">
                      <NumberInput id="forecast_holdout_share" name="forecast_holdout_share" defaultValue={String(Math.round(settings.forecast_holdout_share * 1000) / 10)} unit="%" invalid={!!e.forecast_holdout_share} />
                    </Field>
                  </div>
                </div>
              );
            }}
          </ActionForm>
        </SectionCard>
      </div>

      <div className="grid content-start gap-6">
        <SectionCard title="Profile" description={user.email} bodyClassName="p-4">
          <ActionForm action={saveProfile} submitLabel="Save profile">
            {(state) => {
              const e = state.fieldErrors ?? {};
              return (
                <div className="grid gap-4">
                  <Field id="full_name" label="Full name" error={e.full_name}>
                    <TextInput id="full_name" name="full_name" defaultValue={user.fullName ?? ""} autoComplete="name" invalid={!!e.full_name} />
                  </Field>
                  <Field id="company" label="Company" optional error={e.company}>
                    <TextInput id="company" name="company" defaultValue={user.company ?? ""} autoComplete="organization" invalid={!!e.company} />
                  </Field>
                </div>
              );
            }}
          </ActionForm>
        </SectionCard>

        <SectionCard
          title={
            <span className="flex items-center gap-2 text-destructive">
              <TriangleAlertIcon className="size-4" /> Clear workspace
            </span>
          }
          description="Deletes all products, BOMs, work stations, demand, plans and orders. Your account and settings stay."
          className="border-destructive/30"
          bodyClassName="grid gap-3 p-4"
        >
          <div className="grid gap-1.5">
            <Label htmlFor="confirm-clear" className="text-[13px] font-normal text-muted-foreground">
              Type <span className="font-mono font-semibold text-foreground">DELETE</span> to confirm
            </Label>
            <Input id="confirm-clear" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="h-9 bg-card font-mono" autoComplete="off" />
          </div>
          <Button
            variant="destructive"
            className="h-9 w-fit"
            disabled={confirmText !== "DELETE" || clearing}
            onClick={() =>
              startClear(async () => {
                const result = await clearWorkspace(confirmText);
                if (result.status === "success") {
                  toast.success(result.message);
                  setConfirmText("");
                } else toast.error(result.message);
              })
            }
          >
            {clearing ? <Loader2Icon className="animate-spin" /> : null}
            Delete all workspace data
          </Button>
        </SectionCard>

        <SectionCard
          title={
            <span className="flex items-center gap-2 text-destructive">
              <TriangleAlertIcon className="size-4" /> Delete account
            </span>
          }
          description="Permanently deletes your account and every piece of data in it. This cannot be undone."
          className="border-destructive/30"
          bodyClassName="grid gap-3 p-4"
        >
          <div className="grid gap-1.5">
            <Label htmlFor="confirm-delete" className="text-[13px] font-normal text-muted-foreground">
              Type your email <span className="font-mono font-semibold text-foreground">{user.email}</span> to confirm
            </Label>
            <Input id="confirm-delete" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} className="h-9 bg-card font-mono" autoComplete="off" />
          </div>
          <Button
            variant="destructive"
            className="h-9 w-fit"
            disabled={deleteText.trim().toLowerCase() !== user.email.toLowerCase() || deleting}
            onClick={() =>
              startDelete(async () => {
                const result = await deleteAccount(deleteText);
                if (result?.status === "error") toast.error(result.message);
              })
            }
          >
            {deleting ? <Loader2Icon className="animate-spin" /> : null}
            Delete my account
          </Button>
          <p className="text-xs text-muted-foreground">
            See the <a href="/privacy" className="underline underline-offset-2">privacy notice</a> for what is stored.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
