"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { ClipboardListIcon, ListPlusIcon, Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/data/confirm-dialog";
import { EmptyState } from "@/components/data/empty-state";
import { FormDialog } from "@/components/data/form-dialog";
import { NumberInput, SelectField, TextInput } from "@/components/data/inputs";
import { SectionCard } from "@/components/data/section-card";
import { Field } from "@/components/forms/field";
import { Kpi, KpiRow, Segmented } from "@/components/planning/controls";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { createOrdersFromPlan, deleteBatch, deleteProductionOrder, saveBatch, saveProductionOrder } from "@/lib/actions/shop-floor";
import { weekLabel } from "@/lib/dates";
import { formatDate, formatMinutes, formatNumber, formatPercent } from "@/lib/format";
import { buildPlan, type PlanningData } from "@/lib/planning/model";
import { finishDate, orderProgress, processingMinutes, qualitySummary } from "@/lib/planning/shop-floor";
import { ORDER_STATUS_LABEL, type Batch, type OrderStatus, type ProductionOrder } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useReadOnlyGuard } from "@/components/app/workspace";

const STATUS_TONE: Record<OrderStatus, string> = {
  planned: "bg-muted text-muted-foreground",
  released: "bg-info/15 text-info",
  in_progress: "bg-brand-soft text-brand",
  completed: "bg-success-soft text-success",
  cancelled: "bg-muted text-muted-foreground line-through",
};

const isOpen = (o: ProductionOrder) => o.status !== "completed" && o.status !== "cancelled";

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OrdersView({ data, orders, batches, today }: { data: PlanningData; orders: ProductionOrder[]; batches: Batch[]; today: string }) {
  const [filter, setFilter] = useState<"open" | "all" | "done">("open");
  const [orderDialog, setOrderDialog] = useState<{ open: boolean; order: ProductionOrder | null }>({ open: false, order: null });
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ProductionOrder | null>(null);
  const [fromPlan, setFromPlan] = useState(false);

  const productById = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const stationById = useMemo(() => new Map(data.workStations.map((s) => [s.id, s])), [data.workStations]);
  const batchesByOrder = useMemo(() => {
    const m = new Map<string, Batch[]>();
    for (const b of batches) m.set(b.order_id, [...(m.get(b.order_id) ?? []), b]);
    return m;
  }, [batches]);

  const rows = useMemo(
    () =>
      orders
        .map((o) => ({ order: o, progress: orderProgress(o.units_required, o.expected_scrap_rate, batchesByOrder.get(o.id) ?? []) }))
        .sort((a, b) => (b.order.order_no > a.order.order_no ? 1 : -1)),
    [orders, batchesByOrder],
  );
  const visible = rows.filter((r) => (filter === "all" ? true : filter === "open" ? isOpen(r.order) : !isOpen(r.order)));
  const open = rows.filter((r) => isOpen(r.order));
  const late = open.filter((r) => r.order.planned_finish && r.order.planned_finish.slice(0, 10) < today);
  const detail = rows.find((r) => r.order.id === detailId) ?? null;

  const makeable = data.products.filter((p) => p.type !== "raw");

  return (
    <div className="grid gap-4">
      {orders.length === 0 ? (
        <EmptyState
          icon={ClipboardListIcon}
          title="No production orders yet"
          actions={
            <>
              <Button className="h-9" onClick={() => setFromPlan(true)} disabled={data.demand.length === 0}>
                <ListPlusIcon /> Create from plan
              </Button>
              <Button variant="outline" className="h-9" onClick={() => setOrderDialog({ open: true, order: null })} disabled={makeable.length === 0}>
                <PlusIcon /> New order
              </Button>
            </>
          }
        >
          Turn planned order releases from MRP into production orders, or create one by hand. Record batches as work is done
          to track progress, scrap and finish dates.
        </EmptyState>
      ) : (
        <>
          <KpiRow columns={4}>
            <Kpi label="Open orders" value={open.length} note={`${orders.length} in total`} />
            <Kpi label="In production" value={formatNumber(open.reduce((s, r) => s + r.progress.inProduction, 0))} note="units started, not finished" tone="brand" />
            <Kpi label="In queue" value={formatNumber(open.reduce((s, r) => s + r.progress.inQueue, 0))} note="units still to start" />
            <Kpi label="Late" value={late.length} note="planned finish has passed" tone={late.length ? "warning" : "success"} />
          </KpiRow>

          <div className="flex flex-wrap items-end gap-3">
            <Segmented
              label="Show"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "open", label: `Open (${open.length})` },
                { value: "done", label: "Completed or cancelled" },
                { value: "all", label: "All" },
              ]}
            />
            <div className="ml-auto flex flex-wrap gap-2">
              <Button variant="outline" className="h-9" onClick={() => setFromPlan(true)}>
                <ListPlusIcon /> Create from plan
              </Button>
              <Button className="h-9" onClick={() => setOrderDialog({ open: true, order: null })}>
                <PlusIcon /> New order
              </Button>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-[13px]">
                <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Order</th>
                    <th className="px-3 py-2.5 font-medium">Product</th>
                    <th className="px-3 py-2.5 font-medium">Station</th>
                    <th className="px-3 py-2.5 text-right font-medium">Required</th>
                    <th className="px-3 py-2.5 text-right font-medium">To start</th>
                    <th className="px-3 py-2.5 text-right font-medium">Finished</th>
                    <th className="px-3 py-2.5 text-right font-medium">In production</th>
                    <th className="px-3 py-2.5 text-right font-medium">In queue</th>
                    <th className="px-3 py-2.5 font-medium">Progress</th>
                    <th className="px-3 py-2.5 font-medium">Planned finish</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular">
                  {visible.map(({ order: o, progress: p }) => {
                    const product = productById.get(o.product_id);
                    const isLate = isOpen(o) && o.planned_finish && o.planned_finish.slice(0, 10) < today;
                    return (
                      <tr key={o.id} className="cursor-pointer border-t border-border hover:bg-muted/40" onClick={() => setDetailId(o.id)}>
                        <td className="px-4 py-2.5 font-medium">{o.order_no}</td>
                        <td className="px-3 py-2.5">
                          {product?.code} <span className="font-sans text-muted-foreground">{product?.name}</span>
                        </td>
                        <td className="px-3 py-2.5 font-sans">{o.work_station_id ? stationById.get(o.work_station_id)?.name : <span className="text-muted-foreground">–</span>}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(o.units_required)}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(p.unitsToStart)}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(p.finished)}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(p.inProduction)}</td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(p.inQueue)}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                              <div className={cn("h-full rounded-full", p.progress >= 1 ? "bg-success" : "bg-brand")} style={{ width: `${Math.min(100, p.progress * 100)}%` }} />
                            </div>
                            <span className="text-xs">{formatPercent(p.progress, 0)}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-sans">
                          {o.planned_finish ? formatDate(o.planned_finish.slice(0, 10)) : <span className="text-muted-foreground">–</span>}
                          {isLate ? <Badge className="ml-2 bg-warning-soft text-warning">Late</Badge> : null}
                        </td>
                        <td className="px-4 py-2.5 font-sans">
                          <Badge variant="secondary" className={STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                  {visible.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-10 text-center font-sans text-muted-foreground">
                        No orders in this view.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <OrderDialog
        open={orderDialog.open}
        onOpenChange={(o) => setOrderDialog((s) => ({ ...s, open: o }))}
        order={orderDialog.order}
        data={data}
      />

      {detail ? (
        <OrderDetail
          key={detail.order.id}
          row={detail}
          data={data}
          batches={batchesByOrder.get(detail.order.id) ?? []}
          onClose={() => setDetailId(null)}
          onEdit={() => {
            const order = detail.order;
            setDetailId(null);
            setOrderDialog({ open: true, order });
          }}
          onDelete={() => {
            const order = detail.order;
            setDetailId(null);
            setDeleting(order);
          }}
        />
      ) : null}

      <FromPlanDialog open={fromPlan} onOpenChange={setFromPlan} data={data} />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.order_no ?? "order"}?`}
        description="Its batches are deleted too, which removes their quality records. Cancelling the order keeps the history."
        onConfirm={() => deleteProductionOrder(deleting!.id)}
      />
    </div>
  );
}

function OrderDialog({ open, onOpenChange, order, data }: { open: boolean; onOpenChange: (o: boolean) => void; order: ProductionOrder | null; data: PlanningData }) {
  const o = order;
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={o ? `Edit ${o.order_no}` : "New production order"}
      description="Units to start are calculated from the units required and the expected scrap rate. The planned finish uses the routing at the chosen station."
      action={saveProductionOrder}
      submitLabel={o ? "Save order" : "Create order"}
      className="sm:max-w-2xl"
    >
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <div className="grid gap-4">
            <input type="hidden" name="id" value={o?.id ?? ""} />
            <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
              <Field id="order_no" label="Order number" optional error={e.order_no} hint="Empty: next PO number">
                <TextInput id="order_no" name="order_no" defaultValue={o?.order_no} placeholder="PO-0001" className="font-mono" invalid={!!e.order_no} />
              </Field>
              <Field id="product_id" label="Product" error={e.product_id}>
                <SelectField
                  id="product_id"
                  name="product_id"
                  defaultValue={o?.product_id}
                  options={data.products.filter((p) => p.type !== "raw").map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
                  placeholder="Choose a product"
                  invalid={!!e.product_id}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="units_required" label="Units required" error={e.units_required} hint="Good units needed">
                <NumberInput id="units_required" name="units_required" inputMode="numeric" defaultValue={o ? String(o.units_required) : ""} invalid={!!e.units_required} />
              </Field>
              <Field id="expected_scrap_rate" label="Expected scrap" optional error={e.expected_scrap_rate} hint="Empty: product default">
                <NumberInput id="expected_scrap_rate" name="expected_scrap_rate" defaultValue={o ? String(Math.round(o.expected_scrap_rate * 10000) / 100) : ""} unit="%" invalid={!!e.expected_scrap_rate} />
              </Field>
              <Field id="status" label="Status" error={e.status}>
                <SelectField
                  id="status"
                  name="status"
                  defaultValue={o?.status ?? "planned"}
                  options={(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s] }))}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="work_station_id" label="Work station" optional error={e.work_station_id}>
                <SelectField
                  id="work_station_id"
                  name="work_station_id"
                  defaultValue={o?.work_station_id ?? "none"}
                  options={[{ value: "none", label: "Not assigned" }, ...data.workStations.map((s) => ({ value: s.id, label: s.name }))]}
                />
              </Field>
              <Field id="start_date" label="Start date" optional error={e.start_date}>
                <TextInput id="start_date" name="start_date" type="date" defaultValue={o?.start_date ?? ""} invalid={!!e.start_date} />
              </Field>
              <Field id="queue_time_min" label="Queue time" error={e.queue_time_min} hint="Waiting before work starts">
                <NumberInput id="queue_time_min" name="queue_time_min" inputMode="numeric" defaultValue={String(o?.queue_time_min ?? 0)} unit="min" invalid={!!e.queue_time_min} />
              </Field>
            </div>
            <Field id="notes" label="Notes" optional error={e.notes}>
              <Textarea id="notes" name="notes" rows={2} defaultValue={o?.notes ?? ""} className="bg-card" />
            </Field>
          </div>
        );
      }}
    </FormDialog>
  );
}

function OrderDetail({
  row,
  data,
  batches,
  onClose,
  onEdit,
  onDelete,
}: {
  row: { order: ProductionOrder; progress: ReturnType<typeof orderProgress> };
  data: PlanningData;
  batches: Batch[];
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { order: o, progress: p } = row;
  const [batchDialog, setBatchDialog] = useState<{ open: boolean; batch: Batch | null }>({ open: false, batch: null });
  const [deletingBatch, setDeletingBatch] = useState<Batch | null>(null);
  const product = data.products.find((x) => x.id === o.product_id);
  const station = data.workStations.find((s) => s.id === o.work_station_id);
  const routing = data.routings.find((r) => r.product_id === o.product_id && r.work_station_id === o.work_station_id);
  const q = qualitySummary(batches);
  const processing = station && routing ? processingMinutes(p.unitsToStart, station.stations_available, routing.setup_time_min, routing.standard_cycle_time_min) : null;
  const finish = station && processing !== null && o.start_date ? finishDate(o.start_date, processing + o.queue_time_min, station) : null;

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{o.order_no}</span> · {product?.code} {product?.name}
            <Badge variant="secondary" className={STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</Badge>
          </DialogTitle>
          <DialogDescription>
            {station ? `At ${station.name}` : "No work station assigned"}
            {o.start_date ? ` · starts ${formatDate(o.start_date)}` : ""}
            {o.planned_finish ? ` · planned finish ${formatDate(o.planned_finish.slice(0, 10))}` : ""}
          </DialogDescription>
        </DialogHeader>

        <KpiRow columns={5}>
          <Kpi label="Units to start" value={formatNumber(p.unitsToStart)} note={`${formatNumber(o.units_required)} required at ${formatPercent(o.expected_scrap_rate)} scrap`} />
          <Kpi label="Finished (good)" value={formatNumber(p.finished)} note={formatPercent(p.progress, 0) + " of required"} tone="success" />
          <Kpi label="In production" value={formatNumber(p.inProduction)} note="started, not finished" tone="brand" />
          <Kpi label="In queue" value={formatNumber(p.inQueue)} note="not started yet" />
          <Kpi label="Scrapped" value={formatNumber(p.scrapped)} note={q.scrapRate === null ? "–" : `${formatPercent(q.scrapRate)} scrap rate`} />
        </KpiRow>

        <SectionCard
          title="Batches"
          description="Each batch records what was started, produced, found defective, reworked (second pass) and scrapped."
          actions={
            <Button className="h-8" onClick={() => setBatchDialog({ open: true, batch: null })}>
              <PlusIcon /> Record batch
            </Button>
          }
        >
          {batches.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">No batches yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-[13px]">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="px-4 py-2 font-medium">Started</th>
                    <th className="px-3 py-2 font-medium">Finished</th>
                    <th className="px-3 py-2 text-right font-medium">Started</th>
                    <th className="px-3 py-2 text-right font-medium">Produced</th>
                    <th className="px-3 py-2 text-right font-medium">Defective</th>
                    <th className="px-3 py-2 text-right font-medium">2nd pass</th>
                    <th className="px-3 py-2 text-right font-medium">Scrapped</th>
                    <th className="px-3 py-2 text-right font-medium">Conforming</th>
                    <th className="w-20 px-3 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular">
                  {batches.map((b) => (
                    <tr key={b.id} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-2 font-sans">{new Date(b.started_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                      <td className="px-3 py-2 font-sans">{b.finished_at ? new Date(b.finished_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : <span className="text-muted-foreground">Running</span>}</td>
                      <td className="px-3 py-2 text-right">{b.units_started}</td>
                      <td className="px-3 py-2 text-right">{b.units_produced}</td>
                      <td className="px-3 py-2 text-right">{b.defective}</td>
                      <td className="px-3 py-2 text-right">{b.second_pass}</td>
                      <td className="px-3 py-2 text-right">{b.scrapped}</td>
                      <td className="px-3 py-2 text-right font-semibold">{b.units_produced - b.defective + b.second_pass}</td>
                      <td className="px-3 py-2 text-right">
                        <Button variant="ghost" size="icon-sm" aria-label="Edit batch" onClick={() => setBatchDialog({ open: true, batch: b })}>
                          <PencilIcon />
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label="Delete batch" onClick={() => setDeletingBatch(b)}>
                          <Trash2Icon />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <HowCalculated>
          <Formula label="Units to start" formula="⌈units required ÷ (1 − expected scrap rate)⌉" substituted={`⌈${o.units_required} ÷ (1 − ${o.expected_scrap_rate})⌉`} result={formatNumber(p.unitsToStart)} />
          <Formula label="In production" formula="units started − (finished good + scrapped)" substituted={`${p.started} − (${p.finished} + ${p.scrapped})`} result={formatNumber(p.inProduction)} />
          <Formula label="In queue" formula="units to start − units started" substituted={`${p.unitsToStart} − ${p.started}`} result={formatNumber(p.inQueue)} />
          <Formula label="Conforming (finished good)" formula="produced − defective + second pass" substituted={`${q.produced} − ${q.defective} + ${q.secondPass}`} result={formatNumber(q.conforming)} />
          {station && routing && processing !== null ? (
            <>
              <Formula
                label="Processing time"
                formula="setup + ⌈units to start ÷ stations⌉ × cycle time"
                substituted={`${routing.setup_time_min} + ⌈${p.unitsToStart} ÷ ${station.stations_available}⌉ × ${routing.standard_cycle_time_min}`}
                result={`${formatNumber(processing, 1)} min (${formatMinutes(processing)})`}
              />
              {finish ? (
                <Formula
                  label="Finish date (working minutes only)"
                  formula={`start ${formatDate(o.start_date!)} + ${o.queue_time_min} min queue + ${formatNumber(processing, 1)} min work at ${station.shift_min - station.breaks_min - station.maintenance_min} min per day`}
                  result={`${formatDate(finish.finishDate)} (${finish.workingDays} working day${finish.workingDays === 1 ? "" : "s"})`}
                />
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">
              Add a start date, a work station and a routing step for this product at that station to calculate the finish date.
            </p>
          )}
        </HowCalculated>

        <DialogFooter>
          <Button variant="outline" className="h-9 text-destructive" onClick={onDelete}>
            <Trash2Icon /> Delete
          </Button>
          <Button variant="outline" className="h-9" onClick={onEdit}>
            <PencilIcon /> Edit order
          </Button>
          <Button asChild variant="outline" className="h-9">
            <Link href="/app/quality">Quality overview</Link>
          </Button>
        </DialogFooter>

        <BatchDialog
          open={batchDialog.open}
          onOpenChange={(v) => setBatchDialog((s) => ({ ...s, open: v }))}
          batch={batchDialog.batch}
          order={o}
          data={data}
        />
        <ConfirmDialog
          open={deletingBatch !== null}
          onOpenChange={(v) => !v && setDeletingBatch(null)}
          title="Delete this batch?"
          description="Its counts are removed from the order progress and the quality figures."
          onConfirm={() => deleteBatch(deletingBatch!.id)}
        />
      </DialogContent>
    </Dialog>
  );
}

function BatchDialog({ open, onOpenChange, batch, order, data }: { open: boolean; onOpenChange: (o: boolean) => void; batch: Batch | null; order: ProductionOrder; data: PlanningData }) {
  const b = batch;
  const routing = data.routings.find((r) => r.product_id === order.product_id && r.work_station_id === order.work_station_id);
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={b ? "Edit batch" : `Record a batch for ${order.order_no}`}
      description="Defective units are either reworked and passed (second pass), scrapped, or still waiting. Times are in your local time zone."
      action={saveBatch}
      submitLabel={b ? "Save batch" : "Record batch"}
      className="sm:max-w-2xl"
    >
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <div className="grid gap-4">
            <input type="hidden" name="id" value={b?.id ?? ""} />
            <input type="hidden" name="order_id" value={order.id} />
            <input type="hidden" name="tz_offset" value={String(new Date().getTimezoneOffset())} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="started_at" label="Started" error={e.started_at}>
                <TextInput id="started_at" name="started_at" type="datetime-local" defaultValue={toLocalInput(b?.started_at ?? new Date().toISOString())} invalid={!!e.started_at} />
              </Field>
              <Field id="finished_at" label="Finished" optional error={e.finished_at} hint="Empty while running">
                <TextInput id="finished_at" name="finished_at" type="datetime-local" defaultValue={toLocalInput(b?.finished_at)} invalid={!!e.finished_at} />
              </Field>
              <Field id="work_station_id" label="Work station" optional>
                <SelectField
                  id="work_station_id"
                  name="work_station_id"
                  defaultValue={b?.work_station_id ?? order.work_station_id ?? "none"}
                  options={[{ value: "none", label: "Not recorded" }, ...data.workStations.map((s) => ({ value: s.id, label: s.name }))]}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="setup_time_min" label="Setup time" error={e.setup_time_min}>
                <NumberInput id="setup_time_min" name="setup_time_min" defaultValue={String(b?.setup_time_min ?? routing?.setup_time_min ?? 0)} unit="min" invalid={!!e.setup_time_min} />
              </Field>
              <Field id="units_started" label="Units started" error={e.units_started}>
                <NumberInput id="units_started" name="units_started" inputMode="numeric" defaultValue={b ? String(b.units_started) : ""} invalid={!!e.units_started} />
              </Field>
              <Field id="units_produced" label="Units produced" error={e.units_produced} hint="Came out and were inspected">
                <NumberInput id="units_produced" name="units_produced" inputMode="numeric" defaultValue={b ? String(b.units_produced) : "0"} invalid={!!e.units_produced} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="defective" label="Defective" error={e.defective} hint="Failed first inspection">
                <NumberInput id="defective" name="defective" inputMode="numeric" defaultValue={b ? String(b.defective) : "0"} invalid={!!e.defective} />
              </Field>
              <Field id="second_pass" label="Second pass" error={e.second_pass} hint="Reworked and passed">
                <NumberInput id="second_pass" name="second_pass" inputMode="numeric" defaultValue={b ? String(b.second_pass) : "0"} invalid={!!e.second_pass} />
              </Field>
              <Field id="scrapped" label="Scrapped" error={e.scrapped}>
                <NumberInput id="scrapped" name="scrapped" inputMode="numeric" defaultValue={b ? String(b.scrapped) : "0"} invalid={!!e.scrapped} />
              </Field>
            </div>
            <Field id="notes" label="Notes" optional>
              <Textarea id="notes" name="notes" rows={2} defaultValue={b?.notes ?? ""} className="bg-card" />
            </Field>
          </div>
        );
      }}
    </FormDialog>
  );
}

function FromPlanDialog({ open, onOpenChange, data }: { open: boolean; onOpenChange: (o: boolean) => void; data: PlanningData }) {
  const [pending, startTransition] = useTransition();
  const blocked = useReadOnlyGuard();
  const candidates = useMemo(() => {
    if (!open) return [];
    const plan = buildPlan(data, { horizon: 12, topMethod: "CHEAPEST", componentMethod: "L4L", fprPeriods: 3 });
    const productById = new Map(data.products.map((p) => [p.id, p]));
    return plan.mrp.flatMap((r) => {
      const product = productById.get(r.item.id);
      if (!product || product.type === "raw") return [];
      const firstStep = data.routings.filter((x) => x.product_id === product.id).sort((a, b) => a.sequence - b.sequence)[0];
      return r.result.periods
        .filter((p) => p.plannedRelease > 0 && p.period <= 4)
        .map((p) => ({
          key: `${product.id}-${p.period}`,
          product,
          week: plan.weeks[p.period - 1],
          quantity: p.plannedRelease,
          stationId: firstStep?.work_station_id ?? null,
        }));
    });
  }, [open, data]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  return (
    <Dialog open={open} onOpenChange={(v) => !pending && onOpenChange(v)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="pr-8">
          <DialogTitle>Create orders from the plan</DialogTitle>
          <DialogDescription>
            Planned order releases for made items in the next 4 weeks (cheapest method for products, lot-for-lot for components).
            Orders start in the release week at the first routing step&apos;s station.
          </DialogDescription>
        </DialogHeader>
        {candidates.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No planned releases in the next 4 weeks.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2">
                    <Checkbox
                      aria-label="Select all"
                      checked={selected.size === candidates.length}
                      onCheckedChange={(v) => setSelected(v ? new Set(candidates.map((c) => c.key)) : new Set())}
                    />
                  </th>
                  <th className="px-3 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium">Release week</th>
                  <th className="px-3 py-2 text-right font-medium">Quantity</th>
                  <th className="px-3 py-2 font-medium">Station</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular">
                {candidates.map((c) => (
                  <tr key={c.key} className="border-t border-border">
                    <td className="px-3 py-2">
                      <Checkbox
                        aria-label={`Select ${c.product.code} ${weekLabel(c.week)}`}
                        checked={selected.has(c.key)}
                        onCheckedChange={(v) =>
                          setSelected((s) => {
                            const next = new Set(s);
                            if (v) next.add(c.key);
                            else next.delete(c.key);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2">
                      {c.product.code} <span className="font-sans text-muted-foreground">{c.product.name}</span>
                    </td>
                    <td className="px-3 py-2">{weekLabel(c.week)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(c.quantity)}</td>
                    <td className="px-3 py-2 font-sans">{c.stationId ? data.workStations.find((s) => s.id === c.stationId)?.name : <span className="text-muted-foreground">No routing</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <DialogFooter>
          <Button
            className="h-9"
            disabled={selected.size === 0 || pending}
            onClick={() =>
              !blocked() &&
              startTransition(async () => {
                const rows = candidates
                  .filter((c) => selected.has(c.key))
                  .map((c) => ({ product_id: c.product.id, start_date: c.week, units_required: c.quantity, work_station_id: c.stationId }));
                const result = await createOrdersFromPlan(rows);
                if (result.status === "success") {
                  toast.success(result.message);
                  setSelected(new Set());
                  onOpenChange(false);
                } else toast.error(result.message);
              })
            }
          >
            {pending ? <Loader2Icon className="animate-spin" /> : null}
            Create {selected.size} order{selected.size === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
