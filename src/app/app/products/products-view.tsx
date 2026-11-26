"use client";

import { MoreHorizontalIcon, PackageIcon, PencilIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { LoadSampleButton } from "@/components/app/load-sample-button";
import { ConfirmDialog } from "@/components/data/confirm-dialog";
import { EmptyState } from "@/components/data/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteProduct } from "@/lib/actions/master-data";
import { formatMoney, formatNumber, formatPercent } from "@/lib/format";
import { PRODUCT_TYPE_LABEL, type Product, type ProductType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProductDialog } from "./product-dialog";

const FILTERS: { value: ProductType | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "finished", label: "Finished" },
  { value: "component", label: "Components" },
  { value: "raw", label: "Raw materials" },
];

export const TYPE_BADGE: Record<ProductType, string> = {
  finished: "bg-brand-soft text-brand",
  component: "bg-info/15 text-info",
  raw: "bg-muted text-muted-foreground",
};

export function ProductsView({
  products,
  componentCount,
  currency,
}: {
  products: Product[];
  componentCount: Record<string, number>;
  currency: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ProductType | "all">("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Product | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (filter === "all" || p.type === filter) &&
        (!q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)),
    );
  }, [products, query, filter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: products.length };
    for (const p of products) c[p.type] = (c[p.type] ?? 0) + 1;
    return c;
  }, [products]);

  if (products.length === 0) {
    return (
      <>
        <EmptyState
          icon={PackageIcon}
          title="No products yet"
          actions={
            <>
              <Button className="h-9" onClick={() => setCreating(true)}>
                <PlusIcon /> Add product
              </Button>
              <LoadSampleButton />
            </>
          }
        >
          Add the finished goods you sell, then the components and raw materials they are made from.
          Or load a sample office-furniture factory to explore the app.
        </EmptyState>
        <ProductDialog open={creating} onOpenChange={setCreating} product={null} currency={currency} />
      </>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search code or name"
            aria-label="Search products"
            className="h-9 bg-card pl-9"
          />
        </div>
        <div role="tablist" aria-label="Filter by type" className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              role="tab"
              aria-selected={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[13px] font-medium transition-colors",
                filter === f.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="font-mono text-xs opacity-70 tabular">{counts[f.value] ?? 0}</span>
            </button>
          ))}
        </div>
        <Button className="ml-auto h-9" onClick={() => setCreating(true)}>
          <PlusIcon /> Add product
        </Button>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table className="min-w-[960px]">
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="w-28">Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Unit cost</TableHead>
              <TableHead className="text-right">Setup cost</TableHead>
              <TableHead className="text-right">Holding / yr</TableHead>
              <TableHead className="text-right">Lead time</TableHead>
              <TableHead className="text-right">Safety stock</TableHead>
              <TableHead className="text-right">Opening stock</TableHead>
              <TableHead className="text-right">Capacity / wk</TableHead>
              <TableHead className="text-right">Scrap</TableHead>
              <TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="font-mono text-[13px] tabular">
            {visible.map((p) => (
              <TableRow key={p.id} className="cursor-pointer" onClick={() => setEditing(p)}>
                <TableCell className="font-medium">{p.code}</TableCell>
                <TableCell className="font-sans">
                  <span className="font-medium">{p.name}</span>
                  {componentCount[p.id] ? (
                    <span className="ml-2 text-xs text-muted-foreground">{componentCount[p.id]} components</span>
                  ) : null}
                </TableCell>
                <TableCell className="font-sans">
                  <Badge variant="secondary" className={cn("font-medium", TYPE_BADGE[p.type])}>
                    {PRODUCT_TYPE_LABEL[p.type]}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">{formatMoney(p.unit_cost, currency)}</TableCell>
                <TableCell className="text-right">{formatMoney(p.setup_cost, currency)}</TableCell>
                <TableCell className="text-right">{formatMoney(p.holding_cost_year, currency)}</TableCell>
                <TableCell className="text-right">{p.lead_time_weeks} wk</TableCell>
                <TableCell className="text-right">{formatNumber(p.safety_stock)}</TableCell>
                <TableCell className="text-right">{formatNumber(p.opening_stock)}</TableCell>
                <TableCell className="text-right">
                  {p.weekly_capacity === null ? <span className="text-muted-foreground">No limit</span> : formatNumber(p.weekly_capacity)}
                </TableCell>
                <TableCell className="text-right">{formatPercent(p.expected_scrap_rate)}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.code}`}>
                        <MoreHorizontalIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setEditing(p)}>
                        <PencilIcon /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(p)}>
                        <Trash2Icon /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
            {visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={12} className="py-10 text-center font-sans text-muted-foreground">
                  No products match your search.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Click a row to edit it. Holding cost is per unit per year; the weekly schedule uses it divided by the weeks per year in Settings.
      </p>

      <ProductDialog open={creating} onOpenChange={setCreating} product={null} currency={currency} />
      <ProductDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        product={editing}
        currency={currency}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.code ?? "product"}?`}
        description="This also removes its bill-of-materials lines, routings, demand history and saved plans. This cannot be undone."
        onConfirm={() => deleteProduct(deleting!.id)}
      />
    </div>
  );
}
