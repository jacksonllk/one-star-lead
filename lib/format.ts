/** "Nov 23": the US date style every screen uses. */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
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
