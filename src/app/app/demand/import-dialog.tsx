"use client";

import { CheckCircle2Icon, DownloadIcon, FileSpreadsheetIcon, Loader2Icon, PackagePlusIcon, XCircleIcon } from "lucide-react";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/form-message";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { createProductsFromCodes, importDemand } from "@/lib/actions/master-data";
import { weekLabel } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import { DEMAND_TEMPLATE_CSV, parseDemandRows, type Cell, type ParseResult } from "@/lib/import/demand-import";
import type { DemandPoint, Product } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useReadOnlyGuard } from "@/components/app/workspace";

async function readTable(file: File): Promise<Cell[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    return (await readSheet(file)) as Cell[][];
  }
  if (name.endsWith(".csv") || name.endsWith(".txt") || name.endsWith(".tsv")) {
    return parseDelimited(await file.text());
  }
  throw new Error("Choose an .xlsx or .csv file. Older .xls files: open them in Excel and save as .xlsx first.");
}

async function parseDelimited(text: string): Promise<Cell[][]> {
  const Papa = (await import("papaparse")).default;
  const result = Papa.parse<string[]>(text.trim(), { skipEmptyLines: "greedy" });
  return result.data;
}

export function ImportDemandDialog({
  open,
  onOpenChange,
  products,
  existing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  existing: DemandPoint[];
}) {
  const [result, setResult] = useState<ParseResult | null>(null);
  const [table, setTable] = useState<Cell[][] | null>(null);
  const [extraProducts, setExtraProducts] = useState<{ id: string; code: string }[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [reading, setReading] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const blocked = useReadOnlyGuard();

  const existingKeys = useMemo(() => new Set(existing.map((d) => `${d.product_id}|${d.period_start}`)), [existing]);

  const reset = () => {
    setResult(null);
    setTable(null);
    setFileName(null);
    setPasted("");
    if (fileInput.current) fileInput.current.value = "";
  };

  const handleTable = (next: Cell[][], known: { id: string; code: string }[] = [...products, ...extraProducts]) => {
    setTable(next);
    setResult(parseDemandRows(next, known));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setFileName(file.name);
    try {
      handleTable(await readTable(file));
    } catch (error) {
      setResult({ ok: false, error: error instanceof Error ? error.message : "The file could not be read." });
    } finally {
      setReading(false);
    }
  };

  const valid = result?.ok ? result.rows.filter((r) => !r.error) : [];
  const invalid = result?.ok ? result.rows.filter((r) => r.error) : [];
  const updates = valid.filter((r) => existingKeys.has(`${r.productId}|${r.week}`)).length;
  const moved = valid.filter((r) => r.movedToMonday).length;
  const missingCodes = [...new Map(invalid.filter((r) => r.code && !r.productId).map((r) => [r.code.toUpperCase(), r.code])).values()];
  const missingRows = invalid.filter((r) => r.code && !r.productId).length;

  const createMissing = () =>
    !blocked() &&
    startTransition(async () => {
      const response = await createProductsFromCodes(missingCodes);
      if (response.status !== "success" || !response.products || !table) {
        toast.error(response.message ?? "The products could not be created.");
        return;
      }
      toast.success(response.message);
      const known = [...products, ...extraProducts, ...response.products];
      setExtraProducts((prev) => [...prev, ...response.products!]);
      handleTable(table, known);
    });

  const downloadTemplate = () => {
    const blob = new Blob([DEMAND_TEMPLATE_CSV], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lineplan-demand-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const runImport = () =>
    !blocked() &&
    startTransition(async () => {
      const response = await importDemand(
        valid.map((r) => ({ product_id: r.productId!, period_start: r.week!, quantity: r.quantity! })),
      );
      if (response.status === "success") {
        toast.success(response.message);
        reset();
        onOpenChange(false);
      } else {
        toast.error(response.message);
      }
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader className="pr-8">
          <DialogTitle>Import demand history</DialogTitle>
          <DialogDescription>
            One row per product and week, with three columns: product code, week start date and quantity. Existing
            weeks are replaced by the imported values.
          </DialogDescription>
        </DialogHeader>

        {!result || !result.ok ? (
          <Tabs defaultValue="file" className="gap-4">
            <TabsList>
              <TabsTrigger value="file">Upload a file</TabsTrigger>
              <TabsTrigger value="paste">Paste from Excel</TabsTrigger>
            </TabsList>
            <TabsContent value="file" className="grid gap-3">
              <label
                htmlFor="demand-file"
                className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-6 py-10 text-center transition-colors hover:border-brand/60"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void onFile(e.dataTransfer.files[0]);
                }}
              >
                {reading ? <Loader2Icon className="size-6 animate-spin text-muted-foreground" /> : <FileSpreadsheetIcon className="size-6 text-brand" />}
                <span className="text-sm font-medium">{fileName ?? "Drop an .xlsx or .csv file here, or click to choose"}</span>
                <span className="text-xs text-muted-foreground">The first sheet is read. The first row must be the header.</span>
              </label>
              <input
                ref={fileInput}
                id="demand-file"
                type="file"
                accept=".xlsx,.csv,.tsv,.txt"
                className="sr-only"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
            </TabsContent>
            <TabsContent value="paste" className="grid gap-3">
              <Textarea
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                rows={8}
                placeholder={"product_code\tweek_start\tquantity\nOC-200\t2026-01-05\t120"}
                className="bg-card font-mono text-xs"
                aria-label="Pasted spreadsheet cells"
              />
              <Button
                variant="outline"
                className="h-9 w-fit"
                disabled={!pasted.trim()}
                onClick={async () => {
                  setFileName(null);
                  handleTable(await parseDelimited(pasted));
                }}
              >
                Check pasted rows
              </Button>
            </TabsContent>
            {result && !result.ok ? <FormMessage tone="error">{result.error}</FormMessage> : null}
            <button type="button" onClick={downloadTemplate} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-primary hover:underline">
              <DownloadIcon className="size-4" /> Download a CSV template
            </button>
          </Tabs>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2 text-[13px]">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-success-soft px-2.5 py-1 font-medium text-success">
                <CheckCircle2Icon className="size-4" /> {formatNumber(valid.length)} ready
              </span>
              {invalid.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-destructive/10 px-2.5 py-1 font-medium text-destructive">
                  <XCircleIcon className="size-4" /> {formatNumber(invalid.length)} with problems (skipped)
                </span>
              ) : null}
              {updates > 0 ? (
                <span className="rounded-md bg-warning-soft px-2.5 py-1 font-medium text-warning">
                  {formatNumber(updates)} replace existing weeks
                </span>
              ) : null}
              <span className="rounded-md bg-muted px-2.5 py-1 text-muted-foreground">
                Columns: {result.columns.code} · {result.columns.week} · {result.columns.quantity}
              </span>
            </div>
            {missingCodes.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-[13px]">
                <p className="min-w-0 flex-1">
                  {formatNumber(missingRows)} rows use {missingCodes.length} product code{missingCodes.length === 1 ? "" : "s"} that{" "}
                  {missingCodes.length === 1 ? "does" : "do"} not exist yet: <span className="font-mono">{missingCodes.slice(0, 8).join(", ")}{missingCodes.length > 8 ? ", …" : ""}</span>.
                  Create {missingCodes.length === 1 ? "it" : "them"} now and set the costs later on the Products page.
                </p>
                <Button variant="outline" className="h-9" onClick={createMissing} disabled={pending}>
                  {pending ? <Loader2Icon className="animate-spin" /> : <PackagePlusIcon />}
                  Create {missingCodes.length} missing product{missingCodes.length === 1 ? "" : "s"}
                </Button>
              </div>
            ) : null}
            {moved > 0 ? (
              <p className="text-xs text-muted-foreground">
                {formatNumber(moved)} dates were not Mondays and are saved as the Monday of their week.
              </p>
            ) : null}

            <div className="max-h-80 overflow-auto rounded-lg border border-border">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Line</th>
                    <th className="px-3 py-2 font-medium">Product</th>
                    <th className="px-3 py-2 font-medium">Week</th>
                    <th className="px-3 py-2 text-right font-medium">Quantity</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular">
                  {[...invalid, ...valid].slice(0, 300).map((r) => (
                    <tr key={r.line} className={cn("border-t border-border", r.error && "bg-destructive/5")}>
                      <td className="px-3 py-1.5 text-muted-foreground">{r.line}</td>
                      <td className="px-3 py-1.5">{r.code || "–"}</td>
                      <td className="px-3 py-1.5">{r.week ? weekLabel(r.week) : "–"}</td>
                      <td className="px-3 py-1.5 text-right">{r.quantity ?? "–"}</td>
                      <td className={cn("px-3 py-1.5 font-sans text-xs", r.error ? "text-destructive" : "text-success")}>
                        {r.error ?? "OK"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.rows.length > 300 ? (
              <p className="text-xs text-muted-foreground">Showing the first 300 rows (problems first).</p>
            ) : null}
          </div>
        )}

        <DialogFooter>
          {result?.ok ? (
            <Button variant="outline" className="h-9" onClick={reset} disabled={pending}>
              Choose another file
            </Button>
          ) : null}
          <Button className="h-9" disabled={!result?.ok || valid.length === 0 || pending} onClick={runImport}>
            {pending ? <Loader2Icon className="animate-spin" /> : null}
            {pending ? "Importing…" : `Import ${formatNumber(valid.length)} rows`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
