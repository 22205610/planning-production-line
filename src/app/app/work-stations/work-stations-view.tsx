"use client";

import { FactoryIcon, PencilIcon, PlusIcon, RouteIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/data/confirm-dialog";
import { EmptyState } from "@/components/data/empty-state";
import { FormDialog } from "@/components/data/form-dialog";
import { NumberInput, SelectField, TextInput } from "@/components/data/inputs";
import { SectionCard } from "@/components/data/section-card";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteRouting, deleteWorkStation, saveRouting, saveWorkStation } from "@/lib/actions/master-data";
import { formatMinutes, formatNumber } from "@/lib/format";
import { availableMinutesPerDay, weeklyCapacityMinutes } from "@/lib/planning/capacity";
import type { Product, Routing, WorkStation } from "@/lib/types";
import { LoadSampleButton } from "@/components/app/load-sample-button";

export function WorkStationsView({
  stations,
  routings,
  products,
}: {
  stations: WorkStation[];
  routings: Routing[];
  products: Product[];
}) {
  const [stationDialog, setStationDialog] = useState<{ open: boolean; ws: WorkStation | null }>({ open: false, ws: null });
  const [routingDialog, setRoutingDialog] = useState<{ open: boolean; r: Routing | null }>({ open: false, r: null });
  const [deletingStation, setDeletingStation] = useState<WorkStation | null>(null);
  const [deletingRouting, setDeletingRouting] = useState<Routing | null>(null);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const stationById = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);
  const sortedRoutings = useMemo(
    () =>
      [...routings].sort(
        (a, b) =>
          (productById.get(a.product_id)?.code ?? "").localeCompare(productById.get(b.product_id)?.code ?? "") ||
          a.sequence - b.sequence,
      ),
    [routings, productById],
  );

  return (
    <div className="grid gap-6">
      {stations.length === 0 ? (
        <EmptyState
          icon={FactoryIcon}
          title="No work stations yet"
          actions={
            <>
              <Button className="h-9" onClick={() => setStationDialog({ open: true, ws: null })}>
                <PlusIcon /> Add work station
              </Button>
              {products.length === 0 ? <LoadSampleButton /> : null}
            </>
          }
        >
          A work station is a group of identical machines or workplaces, such as Assembly with 3 benches.
          Add its shift, breaks and planned maintenance so capacity can be calculated.
        </EmptyState>
      ) : (
        <SectionCard
          title="Work stations"
          description="Available time = shift − breaks − maintenance. Weekly capacity = stations × available time × working days."
          actions={
            <Button className="h-8" onClick={() => setStationDialog({ open: true, ws: null })}>
              <PlusIcon /> Add work station
            </Button>
          }
        >
          <Table className="min-w-[820px]">
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Stations</TableHead>
                <TableHead className="text-right">Shift</TableHead>
                <TableHead className="text-right">Breaks</TableHead>
                <TableHead className="text-right">Maintenance</TableHead>
                <TableHead className="text-right">Available / day</TableHead>
                <TableHead className="text-right">Days / wk</TableHead>
                <TableHead className="text-right">Weekly capacity</TableHead>
                <TableHead className="w-20"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="font-mono text-[13px] tabular">
              {stations.map((ws) => {
                const weekly = weeklyCapacityMinutes(ws);
                return (
                  <TableRow key={ws.id}>
                    <TableCell className="font-sans font-medium">{ws.name}</TableCell>
                    <TableCell className="text-right">{ws.stations_available}</TableCell>
                    <TableCell className="text-right">{ws.shift_min} min</TableCell>
                    <TableCell className="text-right">{ws.breaks_min} min</TableCell>
                    <TableCell className="text-right">{ws.maintenance_min} min</TableCell>
                    <TableCell className="text-right">{availableMinutesPerDay(ws)} min</TableCell>
                    <TableCell className="text-right">{ws.working_days_per_week}</TableCell>
                    <TableCell className="text-right font-medium">
                      {formatNumber(weekly)} min
                      <span className="block text-xs font-normal text-muted-foreground">{formatMinutes(weekly)}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${ws.name}`} onClick={() => setStationDialog({ open: true, ws })}>
                        <PencilIcon />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${ws.name}`} onClick={() => setDeletingStation(ws)}>
                        <Trash2Icon />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </SectionCard>
      )}

      <SectionCard
        title="Routings"
        description="The steps each product goes through: setup time per batch and cycle time per unit at each work station."
        actions={
          <Button
            className="h-8"
            variant="outline"
            disabled={stations.length === 0 || products.length === 0}
            onClick={() => setRoutingDialog({ open: true, r: null })}
          >
            <PlusIcon /> Add routing step
          </Button>
        }
      >
        {sortedRoutings.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
            <RouteIcon className="size-5" />
            {stations.length === 0 || products.length === 0
              ? "Add products and work stations first, then describe how each product is made."
              : "No routing steps yet. Add one for each work station a product passes through."}
          </div>
        ) : (
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Step</TableHead>
                <TableHead>Work station</TableHead>
                <TableHead className="text-right">Setup time</TableHead>
                <TableHead className="text-right">Cycle time</TableHead>
                <TableHead className="text-right">100 units take</TableHead>
                <TableHead className="w-20"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[13px]">
              {sortedRoutings.map((r) => {
                const p = productById.get(r.product_id);
                const ws = stationById.get(r.work_station_id);
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <span className="font-mono font-medium">{p?.code}</span> <span className="text-muted-foreground">{p?.name}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular">{r.sequence}</TableCell>
                    <TableCell>{ws?.name}</TableCell>
                    <TableCell className="text-right font-mono tabular">{formatNumber(r.setup_time_min, 2)} min</TableCell>
                    <TableCell className="text-right font-mono tabular">{formatNumber(r.standard_cycle_time_min, 4)} min/unit</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground tabular">
                      {formatMinutes(r.setup_time_min + 100 * r.standard_cycle_time_min)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" aria-label="Edit routing step" onClick={() => setRoutingDialog({ open: true, r })}>
                        <PencilIcon />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label="Delete routing step" onClick={() => setDeletingRouting(r)}>
                        <Trash2Icon />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {sortedRoutings.length > 0 ? (
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            &ldquo;100 units take&rdquo; = setup time + 100 × cycle time on one station, as a quick check of the values.
          </p>
        ) : null}
      </SectionCard>

      <FormDialog
        open={stationDialog.open}
        onOpenChange={(open) => setStationDialog((s) => ({ ...s, open }))}
        title={stationDialog.ws ? `Edit ${stationDialog.ws.name}` : "Add work station"}
        description="All times are minutes per shift day."
        action={saveWorkStation}
        submitLabel={stationDialog.ws ? "Save changes" : "Add work station"}
      >
        {(state) => {
          const e = state.fieldErrors ?? {};
          const ws = stationDialog.ws;
          return (
            <div className="grid gap-4">
              <input type="hidden" name="id" value={ws?.id ?? ""} />
              <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                <Field id="name" label="Name" error={e.name}>
                  <TextInput id="name" name="name" defaultValue={ws?.name} placeholder="Assembly" invalid={!!e.name} />
                </Field>
                <Field id="stations_available" label="Stations" error={e.stations_available} hint="Identical, in parallel">
                  <NumberInput id="stations_available" name="stations_available" inputMode="numeric" defaultValue={String(ws?.stations_available ?? 1)} invalid={!!e.stations_available} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="shift_min" label="Scheduled shift" error={e.shift_min}>
                  <NumberInput id="shift_min" name="shift_min" inputMode="numeric" defaultValue={String(ws?.shift_min ?? 480)} unit="min" invalid={!!e.shift_min} />
                </Field>
                <Field id="breaks_min" label="Planned breaks" error={e.breaks_min}>
                  <NumberInput id="breaks_min" name="breaks_min" inputMode="numeric" defaultValue={String(ws?.breaks_min ?? 0)} unit="min" invalid={!!e.breaks_min} />
                </Field>
                <Field id="maintenance_min" label="Planned maintenance" error={e.maintenance_min}>
                  <NumberInput id="maintenance_min" name="maintenance_min" inputMode="numeric" defaultValue={String(ws?.maintenance_min ?? 0)} unit="min" invalid={!!e.maintenance_min} />
                </Field>
              </div>
              <Field id="working_days_per_week" label="Working days per week" error={e.working_days_per_week} className="sm:max-w-[200px]">
                <NumberInput id="working_days_per_week" name="working_days_per_week" inputMode="numeric" defaultValue={String(ws?.working_days_per_week ?? 5)} unit="days" invalid={!!e.working_days_per_week} />
              </Field>
            </div>
          );
        }}
      </FormDialog>

      <FormDialog
        open={routingDialog.open}
        onOpenChange={(open) => setRoutingDialog((s) => ({ ...s, open }))}
        title={routingDialog.r ? "Edit routing step" : "Add routing step"}
        description="Setup time is spent once per batch on each station used; cycle time is spent on every unit."
        action={saveRouting}
        submitLabel={routingDialog.r ? "Save changes" : "Add step"}
      >
        {(state) => {
          const e = state.fieldErrors ?? {};
          const r = routingDialog.r;
          return (
            <div className="grid gap-4">
              <input type="hidden" name="id" value={r?.id ?? ""} />
              <Field id="product_id" label="Product" error={e.product_id}>
                <SelectField
                  id="product_id"
                  name="product_id"
                  defaultValue={r?.product_id}
                  options={products.filter((p) => p.type !== "raw").map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
                  placeholder="Choose a product"
                  invalid={!!e.product_id}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                <Field id="work_station_id" label="Work station" error={e.work_station_id}>
                  <SelectField
                    id="work_station_id"
                    name="work_station_id"
                    defaultValue={r?.work_station_id}
                    options={stations.map((s) => ({ value: s.id, label: s.name }))}
                    placeholder="Choose a work station"
                    invalid={!!e.work_station_id}
                  />
                </Field>
                <Field id="sequence" label="Step no." error={e.sequence}>
                  <NumberInput id="sequence" name="sequence" inputMode="numeric" defaultValue={String(r?.sequence ?? 10)} invalid={!!e.sequence} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="setup_time_min" label="Setup time" error={e.setup_time_min} hint="Per batch">
                  <NumberInput id="setup_time_min" name="setup_time_min" defaultValue={String(r?.setup_time_min ?? 0)} unit="min" invalid={!!e.setup_time_min} />
                </Field>
                <Field id="standard_cycle_time_min" label="Cycle time" error={e.standard_cycle_time_min} hint="Per unit, on one station">
                  <NumberInput id="standard_cycle_time_min" name="standard_cycle_time_min" defaultValue={r ? String(r.standard_cycle_time_min) : ""} unit="min/unit" invalid={!!e.standard_cycle_time_min} />
                </Field>
              </div>
            </div>
          );
        }}
      </FormDialog>

      <ConfirmDialog
        open={deletingStation !== null}
        onOpenChange={(open) => !open && setDeletingStation(null)}
        title={`Delete ${deletingStation?.name ?? "work station"}?`}
        description="Its routing steps are removed too. Stations used by production orders cannot be deleted."
        onConfirm={() => deleteWorkStation(deletingStation!.id)}
      />
      <ConfirmDialog
        open={deletingRouting !== null}
        onOpenChange={(open) => !open && setDeletingRouting(null)}
        title="Delete this routing step?"
        description="Capacity planning will no longer count this step's time."
        onConfirm={() => deleteRouting(deletingRouting!.id)}
      />
    </div>
  );
}
