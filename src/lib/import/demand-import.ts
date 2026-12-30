import { isMonday, mondayOf, parseIsoDate, toIsoDate } from "@/lib/dates";

/*
 * Turns spreadsheet rows (from .xlsx, .csv or pasted cells) into demand records.
 * Pure function: no browser or database access, so it is unit-tested.
 *
 * Expected columns (any order, header names are matched loosely):
 *   product code | week start (any date in the week) | quantity
 * Dates may be real spreadsheet dates, YYYY-MM-DD, or dates written with / . or -
 * (2- or 4-digit year). Whether such dates are day first (Europe) or month first
 * (US Excel, for example 1/15/24) is decided once for the whole column, see
 * detectDateOrder. Any date is moved to the Monday of its week.
 */

export type Cell = string | number | boolean | Date | null | undefined;

export type ImportProduct = { id: string; code: string };

export type ParsedRow = {
  line: number; // 1-based line number in the file, header = line 1
  code: string;
  productId: string | null;
  week: string | null; // Monday, YYYY-MM-DD
  movedToMonday: boolean;
  quantity: number | null;
  error: string | null;
};

export type ParseResult =
  | { ok: false; error: string }
  | { ok: true; rows: ParsedRow[]; columns: { code: string; week: string; quantity: string } };

const HEADER_PATTERNS = {
  code: /^(product|product[ _-]?code|code|item|item[ _-]?code|sku|part|part[ _-]?no\.?|ürün|urun)$/i,
  week: /^(week|week[ _-]?start(ing)?|date|period|period[ _-]?start|week[ _-]?of|hafta|tarih)$/i,
  quantity: /^(qty|quantity|demand|units|sales|amount|miktar|adet)$/i,
};

function normaliseHeader(cell: Cell): string {
  return String(cell ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[()]/g, "");
}

/** Excel stores dates as days since 1899-12-30 (accounting for its 1900 leap-year quirk). */
function fromExcelSerial(serial: number): Date | null {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return null; // 1954 … 2119
  const ms = Math.round(serial) * 86400000;
  return new Date(Date.UTC(1899, 11, 30) + ms);
}

/** Day first (15/01/2026) or month first (01/15/2026). */
export type DateOrder = "dmy" | "mdy";

const SHORT_DATE = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/;

function fromParts(year: string, month: number, day: number): Date | null {
  const y = year.length === 2 ? 2000 + Number(year) : Number(year);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return parseIsoDate(`${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
}

/**
 * Decides whether the short dates in a column are day first or month first.
 * A first number above 12 proves day first; a second number above 12 proves month first.
 * If every date fits both ways (for example 1/8/2024), the order under which more dates
 * fall on a Monday wins, because weekly demand is normally recorded on the week's Monday.
 * Ties fall back to day first, the convention in Cyprus and Europe.
 */
export function detectDateOrder(cells: Cell[]): DateOrder {
  let dayFirstProof = 0;
  let monthFirstProof = 0;
  let dmyMondays = 0;
  let mdyMondays = 0;
  for (const cell of cells) {
    if (typeof cell !== "string") continue;
    const m = SHORT_DATE.exec(cell.trim());
    if (!m) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && b <= 12) dayFirstProof++;
    if (b > 12 && a <= 12) monthFirstProof++;
    const dmy = fromParts(m[3], b, a);
    const mdy = fromParts(m[3], a, b);
    if (dmy && dmy.getUTCDay() === 1) dmyMondays++;
    if (mdy && mdy.getUTCDay() === 1) mdyMondays++;
  }
  if (dayFirstProof !== monthFirstProof) return dayFirstProof > monthFirstProof ? "dmy" : "mdy";
  return mdyMondays > dmyMondays ? "mdy" : "dmy";
}

export function parseDateCell(cell: Cell, order: DateOrder = "dmy"): Date | null {
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return null;
    return new Date(Date.UTC(cell.getUTCFullYear(), cell.getUTCMonth(), cell.getUTCDate()));
  }
  if (typeof cell === "number") return fromExcelSerial(cell);
  if (typeof cell !== "string") return null;
  const s = cell.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s);
  if (iso) return parseIsoDate(`${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`);
  const short = SHORT_DATE.exec(s);
  if (short) {
    const a = Number(short[1]);
    const b = Number(short[2]);
    return order === "dmy" ? fromParts(short[3], b, a) : fromParts(short[3], a, b);
  }
  if (/^\d+(\.\d+)?$/.test(s)) return fromExcelSerial(Number(s));
  return null;
}

/**
 * Whole, non-negative quantity. Accepts "1200", "1 200", "1,200" (comma thousands)
 * and whole numbers written with zero decimals such as "120.0" or "120,00".
 * "1.200" is rejected on purpose: it could mean 1.2 or 1200 depending on the country.
 */
export function parseQuantityCell(cell: Cell): number | null {
  if (typeof cell === "number") return Number.isInteger(cell) && cell >= 0 ? cell : null;
  if (typeof cell !== "string") return null;
  let s = cell.trim().replace(/\s/g, "");
  if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, "");
  s = s.replace(/^(\d+)[.,]0{1,2}$/, "$1");
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

function isBlankRow(row: Cell[]): boolean {
  return row.every((c) => c === null || c === undefined || String(c).trim() === "");
}

export function parseDemandRows(table: Cell[][], products: ImportProduct[]): ParseResult {
  const headerIndex = table.findIndex((row) => !isBlankRow(row));
  if (headerIndex === -1) return { ok: false, error: "The file is empty." };

  const header = table[headerIndex].map(normaliseHeader);
  const find = (pattern: RegExp) => header.findIndex((h) => pattern.test(h));
  const col = { code: find(HEADER_PATTERNS.code), week: find(HEADER_PATTERNS.week), quantity: find(HEADER_PATTERNS.quantity) };

  const missing = (Object.keys(col) as (keyof typeof col)[]).filter((k) => col[k] === -1);
  if (missing.length > 0) {
    const names = { code: "product code", week: "week start (date)", quantity: "quantity" };
    return {
      ok: false,
      error: `Could not find the ${missing.map((m) => names[m]).join(", ")} column. The first row must be a header such as: product_code, week_start, quantity.`,
    };
  }

  const byCode = new Map(products.map((p) => [p.code.trim().toUpperCase(), p.id]));
  const seen = new Map<string, number>();
  const rows: ParsedRow[] = [];
  const dateOrder = detectDateOrder(table.slice(headerIndex + 1).map((r) => r?.[col.week]));

  for (let i = headerIndex + 1; i < table.length; i++) {
    const raw = table[i] ?? [];
    if (isBlankRow(raw)) continue;
    const line = i + 1;
    const code = String(raw[col.code] ?? "").trim();
    const productId = byCode.get(code.toUpperCase()) ?? null;
    const date = parseDateCell(raw[col.week], dateOrder);
    const quantity = parseQuantityCell(raw[col.quantity]);

    let week: string | null = null;
    let movedToMonday = false;
    if (date) {
      const iso = toIsoDate(date);
      movedToMonday = !isMonday(iso);
      week = toIsoDate(mondayOf(date));
    }

    let error: string | null = null;
    if (!code) error = "Product code is empty.";
    else if (!productId) error = `No product with code "${code}". Add it on the Products page first.`;
    else if (!week) error = `"${String(raw[col.week] ?? "")}" is not a date. Use YYYY-MM-DD, for example 2026-01-05.`;
    else if (quantity === null) error = `"${String(raw[col.quantity] ?? "")}" is not a whole number of 0 or more.`;
    else {
      const key = `${productId}|${week}`;
      const first = seen.get(key);
      if (first !== undefined) error = `Same product and week as line ${first}.`;
      else seen.set(key, line);
    }

    rows.push({ line, code, productId, week, movedToMonday, quantity, error });
  }

  if (rows.length === 0) return { ok: false, error: "The file has a header but no data rows." };
  return {
    ok: true,
    rows,
    columns: { code: header[col.code], week: header[col.week], quantity: header[col.quantity] },
  };
}

export const DEMAND_TEMPLATE_CSV = [
  "product_code,week_start,quantity",
  "OC-200,2026-01-05,120",
  "OC-200,2026-01-12,135",
  "EC-100,2026-01-05,44",
].join("\n");
