/** "Nov 23": the US date style every screen uses. */
/** A day in the app's one date format, US style: "Nov 1, 2026". */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** How precisely a date is known. Google gives owner replies only a relative date ("a month ago"). */
export type DatePrecision = "day" | "week" | "month" | "year";

/**
 * A day worked out from a relative date, in the same format, only as precisely as it is known: "Nov 26, 2026" for days
 * and weeks, "Oct 2026" for months, "2024" for years.
 */
export function approxDate(when: { date: string; precision: DatePrecision }): string {
  const d = new Date(`${when.date}T00:00:00Z`);
  if (when.precision === "day" || when.precision === "week") return shortDate(d.toISOString());
  if (when.precision === "month")
    return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  return String(d.getUTCFullYear());
}

/**
 * "today", "yesterday", "3 days ago", "2 weeks ago", "4 months ago": how long ago a date was. Counts calendar days in
 * UTC, like shortDate, so a search from yesterday afternoon reads "yesterday" even when under 24 hours have passed.
 */
export function ago(iso: string, now: Date): string {
  const day = (d: Date) => Math.floor(d.getTime() / 86_400_000);
  const days = day(now) - day(new Date(iso));
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 730) return `${Math.round(days / 30)} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

/**
 * A share from 0 to 1 in percentage points, as the page shows it: one decimal below 10% ("1.4"), whole from 10% up
 * ("42"). Rounding 1 of 69 to "1%" would hide that it is 1.4%, half a point more than 1 of 99. One rule everywhere.
 */
export function percentPoints(share: number): number {
  const pts = share * 100;
  const tenth = Math.round(pts * 10) / 10;
  return tenth < 10 ? tenth : Math.round(pts);
}

/** "1.4%", "42%", "0%": a share from 0 to 1 as the page shows it (percentPoints). */
export const percent = (share: number) => `${percentPoints(share)}%`;
