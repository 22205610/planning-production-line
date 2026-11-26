"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { ArrowDownToLineIcon, ArrowUpFromLineIcon, PlusIcon, SlidersHorizontalIcon, Trash2Icon, WarehouseIcon } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/data/confirm-dialog";
import { EmptyState } from "@/components/data/empty-state";
import { FormDialog } from "@/components/data/form-dialog";
import { NumberInput, SelectField, TextInput } from "@/components/data/inputs";
import { SectionCard } from "@/components/data/section-card";
import { Field } from "@/components/forms/field";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { deleteInventoryTransaction, saveInventoryTransaction, saveReservation, setReservationReleased } from "@/lib/actions/shop-floor";
import { addWeeks, parseIsoDate, toIsoDate, weekLabel } from "@/lib/dates";
import { formatDate, formatNumber } from "@/lib/format";
import { stockPosition, weeklyLedger } from "@/lib/planning/shop-floor";
import type { InventoryTransactionRow, Product, Reservation } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useReadOnlyGuard } from "@/components/app/workspace";

const TYPE_LABEL = { receipt: "Receipt", issue: "Issue", adjustment: "Adjustment" } as const;

export function InventoryView({
  products,
  transactions,
  reservations,
  orders,
  today,
  thisWeek,
}: {
  products: Product[];
  transactions: InventoryTransactionRow[];
  reservations: Reservation[];
  orders: { id: string; order_no: string }[];
  today: string;
  thisWeek: string;
}) {
  const [productId, setProductId] = useState<string | null>(products[0]?.id ?? null);
  const [movement, setMovement] = useState<{ open: boolean; type: "receipt" | "issue" | "adjustment" }>({ open: false, type: "receipt" });
  const [reserving, setReserving] = useState(false);
  const [deleting, setDeleting] = useState<InventoryTransactionRow | null>(null);
  const [toggling, startToggle] = useTransition();
  const blocked = useReadOnlyGuard();

  const positions = useMemo(
    () =>
      products.map((p) => {
        const tx = transactions.filter((t) => t.product_id === p.id);
        const reserved = reservations.filter((r) => r.product_id === p.id && !r.released).reduce((s, r) => s + r.quantity, 0);
        return { product: p, ...stockPosition(p.opening_stock, tx, reserved) };
      }),
    [products, transactions, reservations],
  );

  if (products.length === 0) {
    return (
      <EmptyState
        icon={WarehouseIcon}
        title="Add products first"
        actions={
          <Button asChild className="h-9">
            <Link href="/app/products">Go to Products</Link>
          </Button>
        }
      >
        Inventory is tracked per product. Each product starts with its opening stock.
      </EmptyState>
    );
  }

  const selected = positions.find((p) => p.product.id === productId) ?? positions[0];
  const productTx = transactions.filter((t) => t.product_id === selected.product.id).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at));
  const productRes = reservations.filter((r) => r.product_id === selected.product.id);
  const firstLedgerWeek = toIsoDate(addWeeks(parseIsoDate(thisWeek)!, -7));
  const ledger = weeklyLedger(selected.product.opening_stock, transactions.filter((t) => t.product_id === selected.product.id), firstLedgerWeek, 8);
  const orderNo = new Map(orders.map((o) => [o.id, o.order_no]));

  return (
    <div className="grid gap-4">
      <SectionCard title="Stock position" description="On hand = opening stock + receipts − issues ± adjustments. Available = on hand − reserved. Click a product for its movements.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-[13px]">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Product</th>
                <th className="px-3 py-2 text-right font-medium">Opening</th>
                <th className="px-3 py-2 text-right font-medium">Received</th>
                <th className="px-3 py-2 text-right font-medium">Issued</th>
                <th className="px-3 py-2 text-right font-medium">Adjusted</th>
                <th className="px-3 py-2 text-right font-medium">On hand</th>
                <th className="px-3 py-2 text-right font-medium">Reserved</th>
                <th className="px-3 py-2 text-right font-medium">Available</th>
                <th className="px-4 py-2 font-medium">vs safety stock</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular">
              {positions.map((p) => {
                const below = p.available < p.product.safety_stock;
                return (
                  <tr
                    key={p.product.id}
                    onClick={() => setProductId(p.product.id)}
                    className={cn("cursor-pointer border-t border-border hover:bg-muted/40", p.product.id === selected.product.id && "bg-brand-soft/40")}
                  >
                    <td className="px-4 py-2">
                      {p.product.code} <span className="font-sans text-muted-foreground">{p.product.name}</span>
                    </td>
                    <td className="px-3 py-2 text-right">{formatNumber(p.product.opening_stock)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(p.received)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(p.issued)}</td>
                    <td className="px-3 py-2 text-right">{p.adjusted > 0 ? "+" : ""}{formatNumber(p.adjusted)}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatNumber(p.onHand)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(p.reserved)}</td>
                    <td className={cn("px-3 py-2 text-right font-semibold", p.available < 0 && "text-destructive")}>{formatNumber(p.available)}</td>
                    <td className="px-4 py-2 font-sans">
                      {below ? (
                        <Badge className="bg-warning-soft text-warning">Below {formatNumber(p.product.safety_stock)}</Badge>
                      ) : (
                        <Badge className="bg-success-soft text-success">OK</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-sm font-semibold">
          <span className="font-mono">{selected.product.code}</span> {selected.product.name}
        </h2>
        <Button className="h-9" onClick={() => setMovement({ open: true, type: "receipt" })}>
          <ArrowDownToLineIcon /> Receipt
        </Button>
        <Button variant="outline" className="h-9" onClick={() => setMovement({ open: true, type: "issue" })}>
          <ArrowUpFromLineIcon /> Issue
        </Button>
        <Button variant="outline" className="h-9" onClick={() => setMovement({ open: true, type: "adjustment" })}>
          <SlidersHorizontalIcon /> Adjust
        </Button>
        <Button variant="outline" className="h-9" onClick={() => setReserving(true)}>
          <PlusIcon /> Reserve
        </Button>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Weekly ledger" description="Closing = opening + received − issued ± adjusted. Each week opens with the previous week's closing.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[13px]">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 font-medium">Week</th>
                  <th className="px-3 py-2 text-right font-medium">Opening</th>
                  <th className="px-3 py-2 text-right font-medium">Received</th>
                  <th className="px-3 py-2 text-right font-medium">Issued</th>
                  <th className="px-3 py-2 text-right font-medium">Adjusted</th>
                  <th className="px-4 py-2 text-right font-medium">Closing</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular">
                {ledger.map((row) => (
                  <tr key={row.week} className={cn("border-b border-border/60 last:border-0", row.week === thisWeek && "bg-brand-soft/40")}>
                    <td className="px-4 py-1.5">{weekLabel(row.week)}</td>
                    <td className="px-3 py-1.5 text-right">{formatNumber(row.opening)}</td>
                    <td className="px-3 py-1.5 text-right">{row.received ? formatNumber(row.received) : "·"}</td>
                    <td className="px-3 py-1.5 text-right">{row.issued ? formatNumber(row.issued) : "·"}</td>
                    <td className="px-3 py-1.5 text-right">{row.adjusted ? formatNumber(row.adjusted) : "·"}</td>
                    <td className="px-4 py-1.5 text-right font-semibold">{formatNumber(row.closing)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <div className="grid content-start gap-4">
          <SectionCard title="Movements" description="Newest first">
            {productTx.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">No movements yet. Record receipts and issues as stock moves.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-[13px]">
                  <tbody>
                    {productTx.map((t) => (
                      <tr key={t.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-2 whitespace-nowrap">{formatDate(t.occurred_on)}</td>
                        <td className="px-3 py-2">
                          <Badge variant="secondary" className={t.type === "receipt" ? "bg-success-soft text-success" : t.type === "issue" ? "bg-brand-soft text-brand" : ""}>
                            {TYPE_LABEL[t.type]}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular">
                          {t.type === "issue" ? "−" : t.quantity > 0 ? "+" : ""}
                          {formatNumber(Math.abs(t.quantity))}
                        </td>
                        <td className="max-w-40 truncate px-3 py-2 text-muted-foreground">{t.reference ?? t.note ?? ""}</td>
                        <td className="px-2 py-2 text-right">
                          <Button variant="ghost" size="icon-sm" aria-label="Delete movement" onClick={() => setDeleting(t)}>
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

          <SectionCard title="Reservations" description="Stock set aside for an order. Released reservations no longer reduce available stock.">
            {productRes.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">Nothing reserved.</p>
            ) : (
              <ul className="divide-y divide-border">
                {productRes.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-4 py-2 text-[13px]">
                    <span className="font-mono font-medium tabular">{formatNumber(r.quantity)}</span>
                    <span className="text-muted-foreground">{r.order_id ? `for ${orderNo.get(r.order_id) ?? "an order"}` : "general"}</span>
                    <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                      {r.released ? "Released" : "Active"}
                      <Switch
                        checked={!r.released}
                        disabled={toggling}
                        aria-label={r.released ? "Restore reservation" : "Release reservation"}
                        onCheckedChange={(active) =>
                          !blocked() &&
                          startToggle(async () => {
                            const result = await setReservationReleased(r.id, !active);
                            if (result.status === "success") toast.success(result.message);
                            else toast.error(result.message);
                          })
                        }
                      />
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      <HowCalculated>
        <Formula label="Closing quantity" formula="Closing = Opening + Received − Issued (± adjustments)" />
        <Formula label="Warehouse (available) units" formula="Available = On hand − Allocated/Reserved" substituted={`${formatNumber(selected.onHand)} − ${formatNumber(selected.reserved)}`} result={formatNumber(selected.available)} />
        <p className="text-muted-foreground">Forecasting, the production schedule and MRP start from this available stock (never below 0).</p>
      </HowCalculated>

      <FormDialog
        open={movement.open}
        onOpenChange={(o) => setMovement((s) => ({ ...s, open: o }))}
        title={`${TYPE_LABEL[movement.type]} · ${selected.product.code}`}
        description={
          movement.type === "adjustment"
            ? "Corrects stock after a count. Use a negative number to reduce stock."
            : movement.type === "receipt"
              ? "Stock coming in: deliveries and finished production."
              : "Stock going out: shipments and material used in production."
        }
        action={saveInventoryTransaction}
        submitLabel={`Record ${TYPE_LABEL[movement.type].toLowerCase()}`}
      >
        {(state) => {
          const e = state.fieldErrors ?? {};
          return (
            <div className="grid gap-4">
              <input type="hidden" name="product_id" value={selected.product.id} />
              <input type="hidden" name="type" value={movement.type} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="occurred_on" label="Date" error={e.occurred_on}>
                  <TextInput id="occurred_on" name="occurred_on" type="date" defaultValue={today} invalid={!!e.occurred_on} />
                </Field>
                <Field id="quantity" label="Quantity" error={e.quantity}>
                  <NumberInput id="quantity" name="quantity" inputMode="numeric" unit={selected.product.unit} invalid={!!e.quantity} />
                </Field>
              </div>
              <Field id="reference" label="Reference" optional error={e.reference} hint="Delivery note, order number…">
                <TextInput id="reference" name="reference" invalid={!!e.reference} />
              </Field>
              <Field id="note" label="Note" optional error={e.note}>
                <TextInput id="note" name="note" invalid={!!e.note} />
              </Field>
            </div>
          );
        }}
      </FormDialog>

      <FormDialog open={reserving} onOpenChange={setReserving} title={`Reserve ${selected.product.code}`} description="Reserved stock is excluded from available stock until you release it." action={saveReservation} submitLabel="Reserve">
        {(state) => {
          const e = state.fieldErrors ?? {};
          return (
            <div className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="product_id" value={selected.product.id} />
              <Field id="res-quantity" label="Quantity" error={e.quantity}>
                <NumberInput id="res-quantity" name="quantity" inputMode="numeric" unit={selected.product.unit} invalid={!!e.quantity} />
              </Field>
              <Field id="res-order" label="For order" optional>
                <SelectField id="res-order" name="order_id" defaultValue="none" options={[{ value: "none", label: "General" }, ...orders.map((o) => ({ value: o.id, label: o.order_no }))]} />
              </Field>
            </div>
          );
        }}
      </FormDialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this movement?"
        description="Stock on hand will be recalculated without it."
        onConfirm={() => deleteInventoryTransaction(deleting!.id)}
      />
    </div>
  );
}
