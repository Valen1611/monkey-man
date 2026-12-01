/** Local YYYY-MM-DD (toISOString would give the UTC day, which is tomorrow after 9 PM in Argentina). */
export function localDay(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local YYYY-MM. */
export const localMonth = (d: Date = new Date()): string => localDay(d).slice(0, 7);

/** True when the stored date has no time of day. */
export const isDayOnly = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Parses a stored date. `new Date("2026-12-01")` would mean midnight UTC, the day before here. */
export const parseDate = (value: string): Date => new Date(isDayOnly(value) ? `${value}T00:00:00` : value);
