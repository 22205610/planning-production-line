/**
 * Week helpers. Planning uses ISO weeks that start on Monday; dates are handled as
 * plain calendar dates ("YYYY-MM-DD") in UTC so time zones never shift a week.
 */

export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Monday of the week that contains `date`. */
export function mondayOf(date: Date): Date {
  const day = date.getUTCDay(); // 0 = Sunday … 6 = Saturday
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diff));
}

export function addWeeks(date: Date, weeks: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + weeks * 7));
}

export function isMonday(isoDate: string): boolean {
  const d = parseIsoDate(isoDate);
  return d !== null && d.getUTCDay() === 1;
}

/** ISO-8601 week number and week-year, e.g. { year: 2026, week: 48 }. */
export function isoWeek(date: Date): { year: number; week: number } {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: target.getUTCFullYear(), week };
}

export function weekLabel(isoDate: string): string {
  const d = parseIsoDate(isoDate);
  if (!d) return isoDate;
  const { year, week } = isoWeek(d);
  return `W${String(week).padStart(2, "0")} ${year}`;
}

/** Mondays between the first and last week (inclusive) that are not in `weeks`. */
export function missingWeeks(weeks: string[]): string[] {
  if (weeks.length < 2) return [];
  const sorted = [...weeks].sort();
  const present = new Set(sorted);
  const first = parseIsoDate(sorted[0]);
  const last = parseIsoDate(sorted[sorted.length - 1]);
  if (!first || !last) return [];
  const result: string[] = [];
  for (let d = first; d <= last; d = addWeeks(d, 1)) {
    const iso = toIsoDate(d);
    if (!present.has(iso)) result.push(iso);
  }
  return result;
}
