/**
 * The numbers on the results and business pages, for one period (3, 6, 12 or 24 months).
 * Computed from the saved reviews, in the browser or on the server, so changing the period never calls the API.
 * Bad = 1 or 2 stars, neutral = 3, good = 4 or 5.
 */
import { isRecent } from "./filter";
import { countThemes, type ThemeCounts } from "./pitch";
import type { KeptBusiness, LeadResult, SearchResult } from "./search";
import type { BusinessType } from "./themes";
import type { Review } from "./types";

export const PERIODS = [3, 6, 12, 24] as const;
export type Period = (typeof PERIODS)[number];

/** Fewer recent bad reviews than this, and a business has "Not enough bad reviews" and ranks last. */
export const ENOUGH_BAD = 3;

export function periodLabel(months: number): string {
  return months === 24 ? "2 years" : `${months} months`;
}

/** A period from a page address, or the fallback when it is missing or not one of the four. */
export function parsePeriod(value: string | null | undefined, fallback: number): Period {
  const n = Number(value);
  if ((PERIODS as readonly number[]).includes(n)) return n as Period;
  return (PERIODS as readonly number[]).includes(fallback) ? (fallback as Period) : 6;
}

export type LeadStats = {
  /** Reviews in the period. */
  total: number;
  good: number;
  neutral: number;
  bad: number;
  /** Bad reviews as a share of all reviews in the period, 0 to 1. */
  badShare: number;
  /** Average stars of the reviews in the period, or null when there are none. */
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
};

function periodStart(now: Date, months: number): Date {
  const start = new Date(now);
  start.setUTCMonth(start.getUTCMonth() - months);
  return start;
}

export function leadStats(lead: LeadResult, type: BusinessType, now: Date, months: number): LeadStats {
  const bad = lead.badReviews.filter((r) => isRecent(r.isoDate, now, months));
  const others = lead.otherRatings.filter(([day]) => isRecent(day, now, months));
  const neutral = others.filter(([, stars]) => stars === 3).length;
  const good = others.length - neutral;
  const total = bad.length + others.length;
  const stars = bad.reduce((n, r) => n + r.rating!, 0) + others.reduce((n, [, s]) => n + s, 0);
  const rating = total ? stars / total : null;
  const badWithText = bad.filter((r) => r.text.trim() !== "");
  return {
    total,
    good,
    neutral,
    bad: bad.length,
    badShare: total ? bad.length / total : 0,
    rating,
    delta: rating !== null && lead.business.rating !== null ? rating - lead.business.rating : null,
    ownerReplied: bad.filter((r) => r.ownerReplied).length,
    latestBad: bad[0]?.isoDate ?? null,
    partial: lead.coverageStart !== null && new Date(lead.coverageStart) > periodStart(now, months),
    coverageStart: lead.coverageStart,
    badWithText,
    themes: countThemes(badWithText, lead.labels, type),
    enough: bad.length >= ENOUGH_BAD,
  };
}

/** The businesses whose reviews are neither read nor failed yet, in Google's order. */
export function pendingBusinesses(result: SearchResult): KeptBusiness[] {
  const done = new Set([...result.leads.map((l) => l.index), ...result.failed]);
  return result.kept.filter((k) => !done.has(k.index));
}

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
  themes: { id: string; name: string; short: string; pitch: boolean; count: number; share: number; example: { text: string; matched?: string } | null }[];
};

/** The numbers for the whole list, for the market line and the complaint chips. */
export function marketStats(ranked: RankedLead[], type: BusinessType): MarketStats {
  const reviews = ranked.reduce((n, r) => n + r.stats.total, 0);
  const bad = ranked.reduce((n, r) => n + r.stats.bad, 0);
  const replied = ranked.reduce((n, r) => n + r.stats.ownerReplied, 0);
  const withText = ranked.reduce((n, r) => n + r.stats.badWithText.length, 0);
  const all = [...type.themes, ...type.shared];
  const themes = all
    .map((t) => {
      let count = 0;
      let example: { text: string; matched?: string } | null = null;
      for (const { lead, stats } of ranked) {
        for (const review of stats.badWithText) {
          if (!lead.labels[review.id]?.includes(t.name)) continue;
          count++;
          example ??= { text: review.textEnglish ?? review.text, matched: lead.evidence[review.id]?.[t.name] };
        }
      }
      return { id: t.id, name: t.name, short: t.short, pitch: type.themes.some((p) => p.id === t.id), count, share: withText ? count / withText : 0, example };
    })
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count);
  return { reviews, bad, badShare: reviews ? bad / reviews : 0, ownerReplyShare: bad ? replied / bad : 0, themes };
}
