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

/** "32%": a share from 0 to 1 as a whole percent. */
export const percent = (share: number) => `${Math.round(share * 100)}%`;
