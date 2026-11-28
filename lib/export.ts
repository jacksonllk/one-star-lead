/**
 * "Export as CSV" on the results page: the businesses on screen, one row each, built around a complaint. With a
 * complaint chosen, only the businesses whose bad reviews mention it, most mentions first. Without one, each business's
 * biggest weakness, the same complaint its business page leads with (lib/compare.ts focusComplaint).
 *
 * The file holds evidence, not messages: the facts set against the other businesses in the search (lib/compare.ts) and
 * customers' own words, one value per column. When the newest reviews read do not reach the period's start, "Rates
 * cover reviews since" gives the day the bad share, the ratings and the compliment shares start from. Outreach and AI tools treat columns as variables and write the messages
 * from them, and numbers in their own columns can be sorted and filtered. Column names say what each value means.
 * Built in the browser from data the page already holds: no request, no API call. No email address until Find email
 * exists.
 */
import { compareLead, complaintQuotes, focusComplaint, reviewsAbout, type ComplaintFact } from "./compare";
import { percent, percentPoints, shortDate } from "./format";
import { mapsLink } from "./links";
import { complaintCount, type RankedLead } from "./stats";

export const CSV_COLUMNS = [
  "Rank",
  "Business",
  "Phone",
  "Website",
  "Address",
  "Google Maps link",
  "Google reviews",
  "Search",
  "Checked on",
  "Period",
  "Rates cover reviews since",
  "Reviews in the period",
  "Key fact",
  "Complaint",
  "Complaint share of bad reviews (%)",
  "Bad reviews with this complaint",
  "Bad reviews",
  "Competitor average for this complaint (%)",
  "Latest bad review with this complaint",
  "Owner reply rate on bad reviews (%)",
  "Competitor average owner reply rate (%)",
  "Rating in the period",
  "Competitor average rating in the period",
  "Rating all time",
  "Competitor average rating all time",
  "Customer quote 1",
  "Customer quote 2",
  "Customer quote 3",
  "Top compliment",
  "Top compliment share of good reviews (%)",
  "Competitor average for top compliment (%)",
] as const;

type Options = {
  ranked: RankedLead[];
  /** "Plumbers in Austin, TX", so rows from several searches keep their context in one file. */
  search: string;
  /** When the search ran, ISO. */
  checkedOn: string;
  /** The chosen complaint's id, or null for each business's own top complaint. */
  complaint: string | null;
  /** "6 months". */
  label: string;
  /** Business and city name words that may appear in a quote (lib/names.ts). */
  allowed: Set<string>;
};

/** The businesses the export holds: with a complaint chosen, those whose bad reviews mention it. */
export function exportedLeads(ranked: RankedLead[], complaint: string | null): RankedLead[] {
  const leads = ranked.filter((r) => r.stats.bad > 0);
  return complaint ? leads.filter((r) => complaintCount(r.stats, complaint) > 0) : leads;
}

/** How many of the checked businesses have at least one bad review about each complaint, by complaint id. */
export function businessesPerComplaint(ranked: RankedLead[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { stats } of ranked)
    for (const t of stats.themes.themes) if (t.count > 0) counts.set(t.id, (counts.get(t.id) ?? 0) + 1);
  return counts;
}

// The same precision as the page: one decimal below 10%, whole from 10% up (lib/format.ts percentPoints).
/**
 * The one sentence a message can be built on, for mail merge with no AI and as context for an AI tool:
 * "53% (20 of 38) of their bad reviews are about missed arrivals, against 17% for competitors."
 */
export function keyFact(c: ComplaintFact): string {
  const head = `${percent(c.share)} (${c.count} of ${c.of}) of their bad reviews are about ${c.short.toLowerCase()}`;
  return c.others === null ? `${head}.` : `${head}, against ${percent(c.others)} for competitors.`;
}

const whole = (share: number | null) => (share === null ? "" : String(percentPoints(share)));
const stars = (rating: number | null) => (rating === null ? "" : rating.toFixed(1));

/** One row per exported business, in the column order of CSV_COLUMNS. */
export function leadRows({ ranked, search, checkedOn, complaint, label, allowed }: Options): string[][] {
  return exportedLeads(ranked, complaint).map((target, i) => {
    const b = target.lead.business;
    const cmp = compareLead(target, ranked, complaint);
    const c = focusComplaint(cmp, complaint)?.fact ?? null;
    const quotes = c ? complaintQuotes(target.lead, reviewsAbout(target, c.name), c.name, allowed, 3) : [];
    const praise = cmp.strengths[0];
    return [
      String(i + 1),
      b.name,
      b.phone ?? "",
      b.website ?? "",
      b.address ?? "",
      mapsLink(b),
      String(b.reviewCount),
      search,
      shortDate(checkedOn),
      `Last ${label}`,
      cmp.since ? shortDate(cmp.since) : "",
      String(cmp.bad.of),
      c ? keyFact(c) : "",
      c?.short ?? "",
      c ? whole(c.share) : "",
      c ? String(c.count) : "",
      c ? String(c.of) : "",
      c ? whole(c.others) : "",
      c?.latest ? shortDate(c.latest) : "",
      whole(cmp.replies.share),
      whole(cmp.replies.others),
      stars(cmp.rating.period),
      stars(cmp.rating.others),
      stars(cmp.rating.allTime),
      stars(cmp.rating.othersAllTime),
      quotes[0]?.text ?? "",
      quotes[1]?.text ?? "",
      quotes[2]?.text ?? "",
      praise?.name ?? "",
      praise ? whole(praise.share) : "",
      praise ? whole(praise.others) : "",
    ];
  });
}

/**
 * One cell, quoted for CSV. A cell that starts with =, +, -, @ or a tab could run as a formula in a spreadsheet, and
 * review text comes from strangers, so such a cell gets a leading apostrophe.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** The whole file. The byte order mark makes Excel read the text as UTF-8, so ★ and accents survive. */
export function toCsv(rows: string[][]): string {
  return "﻿" + [CSV_COLUMNS as readonly string[], ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** "plumbers-austin-tx-calls-not-returned-2026-11-27.csv". */
export function csvFileName(business: string, city: string, complaint: string | null, now: Date): string {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const day = now.toISOString().slice(0, 10);
  return [slug(business), slug(city), slug(complaint ?? "top-complaints"), day].filter(Boolean).join("-") + ".csv";
}
