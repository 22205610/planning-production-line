"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { ChartLineIcon, PencilIcon, PlusIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ConfirmDialog } from "@/components/data/confirm-dialog";
import { EmptyState } from "@/components/data/empty-state";
import { FormDialog } from "@/components/data/form-dialog";
import { NumberInput, SelectField, TextInput } from "@/components/data/inputs";
import { SectionCard } from "@/components/data/section-card";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteDemandPoint, saveDemandPoint } from "@/lib/actions/master-data";
import { missingWeeks, weekLabel } from "@/lib/dates";
import { formatDate, formatNumber } from "@/lib/format";
import type { DemandPoint, Product } from "@/lib/types";
import { ImportDemandDialog } from "./import-dialog";

export function DemandView({ products, demand }: { products: Product[]; demand: DemandPoint[] }) {
  const [productId, setProductId] = useState<string | null>(
    () => products.find((p) => p.type === "finished")?.id ?? products[0]?.id ?? null,
  );
  const [entryDialog, setEntryDialog] = useState<{ open: boolean; point: DemandPoint | null }>({ open: false, point: null });
  const [importOpen, setImportOpen] = useState(false);
  const [deleting, setDeleting] = useState<DemandPoint | null>(null);

  const product = products.find((p) => p.id === productId) ?? null;
  const points = useMemo(
    () => demand.filter((d) => d.product_id === productId).sort((a, b) => a.period_start.localeCompare(b.period_start)),
    [demand, productId],
  );
  const gaps = useMemo(() => missingWeeks(points.map((p) => p.period_start)), [points]);
  const weeksByProduct = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of demand) m.set(d.product_id, (m.get(d.product_id) ?? 0) + 1);
    return m;
  }, [demand]);

  if (products.length === 0) {
    return (
      <EmptyState
        icon={ChartLineIcon}
        title="Add products first"
        actions={
          <Button asChild className="h-9">
            <Link href="/app/products">Go to Products</Link>
          </Button>
        }
      >
        Demand is recorded per product and week, so add your products before entering or importing demand.
      </EmptyState>
    );
  }

  const total = points.reduce((s, p) => s + p.quantity, 0);
  const average = points.length ? total / points.length : 0;
  const peak = points.reduce<DemandPoint | null>((best, p) => (!best || p.quantity > best.quantity ? p : best), null);
  const chartData = points.map((p) => ({ week: p.period_start, label: weekLabel(p.period_start), quantity: p.quantity }));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid w-full gap-1.5 sm:w-80">
          <label htmlFor="demand-product" className="text-sm font-medium">
            Product
          </label>
          <SelectField
            id="demand-product"
            value={productId ?? undefined}
            onValueChange={setProductId}
            options={products.map((p) => ({
              value: p.id,
              label: `${p.code} · ${p.name}`,
              hint: `${weeksByProduct.get(p.id) ?? 0} wk`,
            }))}
          />
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" className="h-9" onClick={() => setImportOpen(true)}>
            <UploadIcon /> Import Excel / CSV
          </Button>
          <Button className="h-9" disabled={!product} onClick={() => setEntryDialog({ open: true, point: null })}>
            <PlusIcon /> Add week
          </Button>
        </div>
      </div>

      {product && points.length === 0 ? (
        <EmptyState
          icon={ChartLineIcon}
          title={`No demand recorded for ${product.code}`}
          actions={
            <>
              <Button className="h-9" onClick={() => setEntryDialog({ open: true, point: null })}>
                <PlusIcon /> Add week
              </Button>
              <Button variant="outline" className="h-9" onClick={() => setImportOpen(true)}>
                <UploadIcon /> Import Excel / CSV
              </Button>
            </>
          }
        >
          Enter weekly demand one week at a time, or import a whole history from a spreadsheet. Forecasting
          needs at least 8 weeks; a full year is better.
        </EmptyState>
      ) : null}

      {product && points.length > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4">
            <Stat label="Weeks recorded" value={formatNumber(points.length)} note={`${formatDate(points[0].period_start)} – ${formatDate(points[points.length - 1].period_start)}`} />
            <Stat label="Average per week" value={formatNumber(average, 1)} note={product.unit} />
            <Stat label="Total" value={formatNumber(total)} note={product.unit} />
            <Stat label="Highest week" value={formatNumber(peak?.quantity ?? 0)} note={peak ? weekLabel(peak.period_start) : ""} />
          </div>

          {gaps.length > 0 ? (
            <FormMessage tone="warning">
<span>
                  {gaps.length === 1 ? "1 week has" : `${gaps.length} weeks have`} no value between the first and last
                  week: {gaps.slice(0, 6).map(weekLabel).join(", ")}
                  {gaps.length > 6 ? ", …" : ""}. Enter 0 for weeks with no demand so forecasts are not distorted.
                </span>
</FormMessage>
          ) : null}

          <SectionCard title="Weekly demand" description={`${product.code} · ${product.name}`} bodyClassName="px-2 pt-4 pb-2">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="demandFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--border)" }}
                    minTickGap={28}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
                    contentStyle={{
                      background: "var(--popover)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      color: "var(--popover-foreground)",
                      fontSize: 12,
                    }}
                    labelFormatter={(_, payload) => {
                      const w = payload?.[0]?.payload?.week as string | undefined;
                      return w ? `${weekLabel(w)} · ${formatDate(w)}` : "";
                    }}
                    formatter={(value) => [`${formatNumber(Number(value))} ${product.unit}`, "Demand"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="quantity"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    fill="url(#demandFill)"
                    dot={false}
                    activeDot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard title="History" description="Newest first. Click a row to edit it.">
            <div className="max-h-[480px] overflow-y-auto">
              <Table className="min-w-[480px]">
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Week</TableHead>
                    <TableHead>Week starting</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead className="w-20"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="font-mono text-[13px] tabular">
                  {[...points].reverse().map((p) => (
                    <TableRow key={p.id} className="cursor-pointer" onClick={() => setEntryDialog({ open: true, point: p })}>
                      <TableCell className="font-medium">{weekLabel(p.period_start)}</TableCell>
                      <TableCell className="font-sans text-muted-foreground">{formatDate(p.period_start)}</TableCell>
                      <TableCell className="text-right">{formatNumber(p.quantity)}</TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${weekLabel(p.period_start)}`} onClick={() => setEntryDialog({ open: true, point: p })}>
                          <PencilIcon />
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${weekLabel(p.period_start)}`} onClick={() => setDeleting(p)}>
                          <Trash2Icon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </SectionCard>
        </>
      ) : null}

      {product ? (
        <FormDialog
          open={entryDialog.open}
          onOpenChange={(open) => setEntryDialog((s) => ({ ...s, open }))}
          title={entryDialog.point ? `Edit ${weekLabel(entryDialog.point.period_start)}` : `Add a week for ${product.code}`}
          description="Weeks start on Monday. If you pick another day, it is saved as the Monday of that week. Saving a week that already has a value replaces it."
          action={saveDemandPoint}
          submitLabel="Save"
        >
          {(state) => {
            const e = state.fieldErrors ?? {};
            return (
              <div className="grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="id" value={entryDialog.point?.id ?? ""} />
                <input type="hidden" name="product_id" value={product.id} />
                <Field id="period_start" label="Week starting" error={e.period_start}>
                  <TextInput id="period_start" name="period_start" type="date" defaultValue={entryDialog.point?.period_start} invalid={!!e.period_start} />
                </Field>
                <Field id="quantity" label="Quantity" error={e.quantity}>
                  <NumberInput id="quantity" name="quantity" inputMode="numeric" defaultValue={entryDialog.point ? String(entryDialog.point.quantity) : ""} unit={product.unit} invalid={!!e.quantity} />
                </Field>
              </div>
            );
          }}
        </FormDialog>
      ) : null}

      <ImportDemandDialog open={importOpen} onOpenChange={setImportOpen} products={products} existing={demand} />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting ? weekLabel(deleting.period_start) : "this week"}?`}
        description="The week will have no value. If demand really was zero, edit it to 0 instead."
        onConfirm={() => deleteDemandPoint(deleting!.id)}
      />
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-mono text-lg font-semibold tabular">{value}</p>
      <p className="truncate text-xs text-muted-foreground">{note}</p>
    </div>
  );
}
