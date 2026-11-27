/**
 * The numbers on the results and business pages, for one period (3, 6, 12 or 24 months).
 * Computed from the saved reviews, in the browser or on the server, so changing the period never calls the API.
 * Bad = 1 or 2 stars, neutral = 3, good = 4 or 5.
 */
import { wantedIndexes } from "./range";
import { isRecent } from "./filter";
import { countThemes, type ThemeCounts } from "./pitch";
import { namesSomeone } from "./names";
import { PRAISE } from "./praise";
import { quoteFor } from "./quotes";
import type { KeptBusiness, LeadResult, SearchResult } from "./search";
import type { BusinessType } from "./themes";
import type { Review } from "./types";

export const PERIODS = [3, 6, 12, 24] as const;
export type Period = (typeof PERIODS)[number];

/**
 * The periods a copy offers. With limited reads (the sign-in demo, lib/context-sign-in.ts readsLimited), only 3 and 6
 * months: on 27 Nov the demo read 18 of 20 businesses in full for 3 months, 12 for 6, but only 8 for 12 and 7 for 24.
 */
export function periodsFor(limited: boolean): readonly Period[] {
  return limited ? [3, 6] : PERIODS;
}

/** Fewer recent bad reviews than this, and a business has "Not enough bad reviews" and ranks last. */
export const ENOUGH_BAD = 3;

export function periodLabel(months: number): string {
  return months === 24 ? "2 years" : `${months} months`;
}

/** A period from a page address, or the fallback when it is missing or not one this copy offers. */
export function parsePeriod(
  value: string | null | undefined,
  fallback: number,
  allowed: readonly Period[] = PERIODS,
): Period {
  const n = Number(value);
  const offered = (v: number) => (allowed as readonly number[]).includes(v);
  if (offered(n)) return n as Period;
  return offered(fallback) ? (fallback as Period) : allowed[allowed.length - 1];
}

/**
 * The rates (total, good, neutral, rateBad, badShare, rating, praise) cover the reviews read in full: the whole period,
 * or from `coverageStart` when the pull did not reach the period's start. `bad` and the themes count every bad review
 * found in the period, because the sign-in path also reads the lowest-rated reviews from further back (lib/context.ts).
 * Mixing the two would put old bad reviews over recent reviews only and overstate the bad share.
 */
export type LeadStats = {
  /** Reviews in the rate window. */
  total: number;
  good: number;
  neutral: number;
  /** Bad reviews found in the period, the evidence. */
  bad: number;
  /** Bad reviews in the rate window. Equals `bad` unless the period is partial. */
  rateBad: number;
  /** Bad reviews as a share of all reviews in the rate window, 0 to 1. */
  badShare: number;
  /** Average stars of the reviews in the rate window, or null when there are none. */
  rating: number | null;
  /** The period's average minus the all-time rating. Negative means worse lately. */
  delta: number | null;
  /** How many of the period's bad reviews the owner replied to. */
  ownerReplied: number;
  /** The newest bad review's date. */
  latestBad: string | null;
  /** True when the pulled reviews do not reach back to the start of the period, so the counts cover less. */
  partial: boolean;
  /** The oldest review pulled, when the pull did not reach every review. */
  coverageStart: string | null;
  /** The period's bad reviews that have text, newest first. Themes and quotes come from these. */
  badWithText: Review[];
  themes: ThemeCounts;
  enough: boolean;
  praise: PraiseStats;
};

export type PraiseStats = {
  /** Good reviews in the period with enough words to read for praise (8 or more). */
  read: number;
  /** Each praise at least one of them mentions, most mentions first, with the newest quote in the period. */
  themes: { id: string; name: string; short: string; count: number; share: number; quote: string | null }[];
};

/**
 * What the period's good reviews praise. Counts cover every good review read, quotes the few kept per praise. `from`
 * starts the count later when the period is partial, like the other rates.
 */
export function praiseStats(lead: LeadResult, now: Date, months: number, from: number | null = null): PraiseStats {
  const counts = new Map<string, number>();
  let read = 0;
  for (const [day, , tags] of lead.otherRatings) {
    if (tags === undefined || !isRecent(day, now, months) || (from !== null && !(Date.parse(day ?? "") >= from))) continue;
    read++;
    for (const id of tags.split(",")) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const themes = PRAISE.filter((p) => counts.has(p.id))
    .map((p) => {
      const count = counts.get(p.id)!;
      const quote = lead.praiseQuotes[p.id]?.find((q) => isRecent(q.day, now, months))?.text ?? null;
      return { id: p.id, name: p.name, short: p.short, count, share: read ? count / read : 0, quote };
    })
    .sort((a, b) => b.count - a.count);
  return { read, themes };
}

function periodStart(now: Date, months: number): Date {
  const start = new Date(now);
  start.setUTCMonth(start.getUTCMonth() - months);
  return start;
}

/** Where a business's rate window starts: the oldest of its newest reviews when those do not reach the period's start. */
function rateFrom(lead: LeadResult, now: Date, months: number): number | null {
  const partial = lead.coverageStart !== null && new Date(lead.coverageStart) > periodStart(now, months);
  return partial ? Date.parse(lead.coverageStart!) : null;
}

export function leadStats(lead: LeadResult, type: BusinessType, now: Date, months: number): LeadStats {
  const from = rateFrom(lead, now, months);
  const partial = from !== null;
  const inRates = (day: string | null | undefined) => from === null || Date.parse(day ?? "") >= from;
  const bad = lead.badReviews.filter((r) => isRecent(r.isoDate, now, months));
  const rateBad = bad.filter((r) => inRates(r.isoDate));
  const others = lead.otherRatings.filter(([day]) => isRecent(day, now, months) && inRates(day));
  const neutral = others.filter(([, stars]) => stars === 3).length;
  const good = others.length - neutral;
  const total = rateBad.length + others.length;
  const stars = rateBad.reduce((n, r) => n + r.rating!, 0) + others.reduce((n, [, s]) => n + s, 0);
  const rating = total ? stars / total : null;
  const badWithText = bad.filter((r) => r.text.trim() !== "");
  return {
    total,
    good,
    neutral,
    bad: bad.length,
    rateBad: rateBad.length,
    badShare: total ? rateBad.length / total : 0,
    rating,
    delta: rating !== null && lead.business.rating !== null ? rating - lead.business.rating : null,
    ownerReplied: bad.filter((r) => r.ownerReplied).length,
    latestBad: bad[0]?.isoDate ?? null,
    partial,
    coverageStart: lead.coverageStart,
    badWithText,
    themes: countThemes(badWithText, lead.labels, type),
    enough: bad.length >= ENOUGH_BAD,
    praise: praiseStats(lead, now, months, from),
  };
}

/** The businesses the user asked to read whose reviews are neither read nor failed yet, in Google's order. */
export function pendingBusinesses(result: SearchResult): KeptBusiness[] {
  const done = new Set([...result.leads.map((l) => l.index), ...result.failed]);
  const wanted = new Set(wantedIndexes(result));
  return result.kept.filter((k) => wanted.has(k.index) && !done.has(k.index));
}

/** Every business asked for, read, or failed: none of these is read again by "Read the next". */
export function handledIndexes(result: SearchResult): Set<number> {
  return new Set([
    ...wantedIndexes(result),
    ...result.leads.map((l) => l.index),
    ...result.failed,
  ]);
}

/**
 * How often the other businesses in the search are praised for each thing, in the period. A business stands out for a
 * praise when its share is well above theirs, which says more than the praise every business gets.
 */
export function praiseOfOthers(leads: LeadResult[], except: number, now: Date, months: number): { read: number; businesses: number; share: (id: string) => number | null } {
  const counts = new Map<string, number>();
  let read = 0;
  let businesses = 0;
  for (const lead of leads) {
    if (lead.index === except) continue;
    const p = praiseStats(lead, now, months, rateFrom(lead, now, months));
    if (p.read === 0) continue;
    businesses++;
    read += p.read;
    for (const t of p.themes) counts.set(t.id, (counts.get(t.id) ?? 0) + t.count);
  }
  return { read, businesses, share: (id) => (read ? (counts.get(id) ?? 0) / read : null) };
}

/** A praise stands out at 10 points or more above the other businesses, from at least 3 reviews (a guess, unverified). */
export const STANDS_OUT = { points: 0.1, minCount: 3 };

export type RankedLead = { lead: LeadResult; stats: LeadStats };

/** The count a complaint filter ranks by: how many of the period's bad reviews mention it. */
export function complaintCount(stats: LeadStats, complaint: string): number {
  return stats.themes.themes.find((t) => t.id === complaint)?.count ?? 0;
}

/**
 * Ranks businesses for one period. With a complaint chosen: most bad reviews about that complaint first.
 * Otherwise: most bad reviews first, then the highest share of bad. Businesses without enough bad reviews go last.
 * Ties keep Google's order.
 */
export function rankForPeriod(leads: LeadResult[], type: BusinessType, now: Date, months: number, complaint?: string | null): RankedLead[] {
  return leads
    .map((lead) => ({ lead, stats: leadStats(lead, type, now, months) }))
    .sort(
      (a, b) =>
        Number(b.stats.enough) - Number(a.stats.enough) ||
        (complaint ? complaintCount(b.stats, complaint) - complaintCount(a.stats, complaint) : 0) ||
        b.stats.bad - a.stats.bad ||
        b.stats.badShare - a.stats.badShare ||
        a.lead.index - b.lead.index,
    );
}

export type MarketStats = {
  reviews: number;
  bad: number;
  badShare: number;
  /** Share of the market's bad reviews the owners replied to, 0 to 1. */
  ownerReplyShare: number;
  /** Each complaint with at least one mention: how many bad reviews mention it, and their share of all bad reviews with text. */
  themes: { id: string; name: string; short: string; pitch: boolean; count: number; share: number; example: string | null }[];
};

/** The numbers for the whole list, for the market line and the complaint chips. `allowed`: business and city name words for quotes. */
export function marketStats(ranked: RankedLead[], type: BusinessType, allowed: Set<string>): MarketStats {
  const reviews = ranked.reduce((n, r) => n + r.stats.total, 0);
  const bad = ranked.reduce((n, r) => n + r.stats.bad, 0);
  // The share uses the bad reviews inside each business's rate window, over the reviews in that window.
  const rateBad = ranked.reduce((n, r) => n + r.stats.rateBad, 0);
  const replied = ranked.reduce((n, r) => n + r.stats.ownerReplied, 0);
  const withText = ranked.reduce((n, r) => n + r.stats.badWithText.length, 0);
  const all = [...type.themes, ...type.shared];
  const themes = all
    .map((t) => {
      let count = 0;
      let example: string | null = null;
      for (const { lead, stats } of ranked) {
        for (const review of stats.badWithText) {
          if (!lead.labels[review.id]?.includes(t.name)) continue;
          count++;
          if (example === null) {
            const quote = quoteFor(review, lead.evidence[review.id]?.[t.name]);
            if (!namesSomeone(quote, allowed)) example = quote;
          }
        }
      }
      return { id: t.id, name: t.name, short: t.short, pitch: type.themes.some((p) => p.id === t.id), count, share: withText ? count / withText : 0, example };
    })
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count);
  return { reviews, bad, badShare: reviews ? rateBad / reviews : 0, ownerReplyShare: bad ? replied / bad : 0, themes };
}
