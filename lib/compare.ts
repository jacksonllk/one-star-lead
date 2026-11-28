/**
 * One business against the other businesses in the same search: the facts a marketer acts on. The business page shows
 * them ("Why contact them", "What customers like"), and the CSV, "Copy lead summary" and "Copy for AI" carry the same
 * numbers, so every output says the same thing.
 *
 * "Others" are the other businesses checked in the search and the review range, pooled: their reviews are added up
 * before the share is taken, so a business with 3 reviews does not weigh as much as one with 300.
 */
import { percentPoints } from "./format";
import { namesSomeone } from "./names";
import { quoteFor } from "./quotes";
import type { LeadResult } from "./search";
import type { RankedLead } from "./stats";
import type { Review } from "./types";

export type ComplaintFact = {
  id: string;
  name: string;
  short: string;
  /** Bad reviews that mention it. */
  count: number;
  /** Every bad review in the period: the share's base. A review with no words mentions nothing, so it only lowers the share. */
  of: number;
  share: number;
  /** The same complaint's share at the other businesses, or null when they have no bad reviews with text. */
  others: number | null;
  /** The newest bad review that mentions it. */
  latest: string | null;
};

export type StrengthFact = { id: string; name: string; count: number; of: number; share: number; others: number | null };

export type Comparison = {
  /** The other businesses compared against. */
  othersCount: number;
  /**
   * When the newest reviews read do not reach back to the period's start, the day they start. The bad review share,
   * the rating and the compliment shares then cover only from this day, and every place that shows them says so.
   * Null when every review in the period was read.
   */
  since: string | null;
  /** Bad reviews as a share of the reviews read in full (LeadStats rate window). */
  bad: { count: number; of: number; share: number | null; others: number | null };
  /** Every complaint with at least one mention, most first. */
  complaints: ComplaintFact[];
  /** The chosen complaint, else the most mentioned. */
  complaint: ComplaintFact | null;
  replies: { replied: number; of: number; share: number | null; others: number | null };
  /** `others` is the competitors' average in the period. `othersAllTime` is their all-time Google rating, weighted by review count. */
  rating: { period: number | null; allTime: number | null; others: number | null; othersAllTime: number | null };
  /** What good reviews praise, most mentioned first. */
  strengths: StrengthFact[];
};

const share = (part: number, whole: number) => (whole > 0 ? part / whole : null);

/**
 * A competitor's figures over the same days as a business whose newest reviews start late, from its kept reviews:
 * every review dated on or after `from`, or after its own start when its newest reviews start later still.
 */
function sameDays(lead: LeadResult, from: number) {
  const start = Math.max(from, lead.coverageStart ? Date.parse(lead.coverageStart) : 0);
  const onOrAfter = (day: string | null | undefined) => Date.parse(day ?? "") >= start;
  const bad = lead.badReviews.filter((r) => onOrAfter(r.isoDate));
  const rest = lead.otherRatings.filter(([day]) => onOrAfter(day));
  const praise = new Map<string, number>();
  for (const [, , tags] of rest) for (const id of (tags ?? "").split(",")) if (id) praise.set(id, (praise.get(id) ?? 0) + 1);
  return {
    bad: bad.length,
    total: bad.length + rest.length,
    stars: bad.reduce((n, r) => n + (r.rating ?? 0), 0) + rest.reduce((n, [, st]) => n + st, 0),
    good: rest.filter(([, st]) => st >= 4).length,
    praise,
  };
}

/**
 * The comparison for `target` among `all` (every business checked in the search and range, `target` included).
 * `complaintId` picks the complaint. Without one, the business's most mentioned complaint.
 */
export function compareLead(target: RankedLead, all: RankedLead[], complaintId: string | null): Comparison {
  const others = all.filter((r) => r.lead.index !== target.lead.index);
  const { stats, lead } = target;
  const themes = stats.themes.themes.filter((t) => t.count > 0);
  const base = stats.bad;
  const othersBase = others.reduce((n, r) => n + r.stats.bad, 0);
  const complaints: ComplaintFact[] = themes.map((theme) => {
    const mentions = others.reduce((n, r) => n + (r.stats.themes.themes.find((t) => t.id === theme.id)?.count ?? 0), 0);
    return {
      id: theme.id,
      name: theme.name,
      short: theme.short,
      count: theme.count,
      of: base,
      share: base ? theme.count / base : 0,
      others: share(mentions, othersBase),
      latest: stats.badWithText.find((r) => lead.labels[r.id]?.includes(theme.name))?.isoDate ?? null,
    };
  });
  const complaint = (complaintId ? complaints.find((c) => c.id === complaintId) : undefined) ?? complaints[0] ?? null;

  // The bad share, the rating and the compliments: when this business's newest reviews start late, the competitors'
  // figures are taken over the same days, so both sides of every comparison cover the same dates.
  const from = stats.partial && stats.coverageStart ? Date.parse(stats.coverageStart) : null;
  const windowed = from === null ? null : others.map((r) => sameDays(r.lead, from));
  const othersRateBad = windowed ? windowed.reduce((n, w) => n + w.bad, 0) : others.reduce((n, r) => n + r.stats.rateBad, 0);
  const othersTotal = windowed ? windowed.reduce((n, w) => n + w.total, 0) : others.reduce((n, r) => n + r.stats.total, 0);
  const othersReplied = others.reduce((n, r) => n + r.stats.ownerReplied, 0);
  const othersBad = others.reduce((n, r) => n + r.stats.bad, 0);
  const rated = others.filter((r) => r.stats.rating !== null && r.stats.total > 0);
  const stars = windowed ? windowed.reduce((n, w) => n + w.stars, 0) : rated.reduce((n, r) => n + r.stats.rating! * r.stats.total, 0);
  const ratedReviews = windowed ? othersTotal : rated.reduce((n, r) => n + r.stats.total, 0);

  // Every good review is the base, as every bad review is for complaints: the table's title gives one count.
  const othersGood = windowed ? windowed.reduce((n, w) => n + w.good, 0) : others.reduce((n, r) => n + r.stats.good, 0);
  const strengths = stats.praise.themes.map((p) => ({
    id: p.id,
    name: p.name,
    count: p.count,
    of: stats.good,
    share: stats.good ? p.count / stats.good : 0,
    others: share(
      windowed
        ? windowed.reduce((n, w) => n + (w.praise.get(p.id) ?? 0), 0)
        : others.reduce((n, r) => n + (r.stats.praise.themes.find((t) => t.id === p.id)?.count ?? 0), 0),
      othersGood,
    ),
  }));

  return {
    othersCount: others.length,
    since: stats.partial ? stats.coverageStart : null,
    bad: { count: stats.rateBad, of: stats.total, share: share(stats.rateBad, stats.total), others: share(othersRateBad, othersTotal) },
    complaints,
    complaint,
    replies: { replied: stats.ownerReplied, of: stats.bad, share: share(stats.ownerReplied, stats.bad), others: share(othersReplied, othersBad) },
    rating: {
      period: stats.rating,
      allTime: lead.business.rating,
      others: share(stars, ratedReviews),
      othersAllTime: share(
        others.reduce((n, r) => n + (r.lead.business.rating ?? 0) * (r.lead.business.rating === null ? 0 : r.lead.business.reviewCount), 0),
        others.reduce((n, r) => n + (r.lead.business.rating === null ? 0 : r.lead.business.reviewCount), 0),
      ),
    },
    strengths,
  };
}

/** The bad reviews that mention a complaint, newest first. */
export function reviewsAbout(target: RankedLead, complaintName: string): Review[] {
  return target.stats.badWithText.filter((r) => target.lead.labels[r.id]?.includes(complaintName));
}

/** Up to `n` short quotes about a complaint, from the sentence with the matched words, never one that names someone. */
export function complaintQuotes(
  lead: LeadResult,
  reviews: Review[],
  complaintName: string,
  allowed: Set<string>,
  n: number,
): { text: string; stars: number | null; date: string | null }[] {
  const out: { text: string; stars: number | null; date: string | null }[] = [];
  for (const r of reviews) {
    if (out.length >= n) break;
    const text = quoteFor(r, lead.evidence[r.id]?.[complaintName]);
    // The same words twice say nothing new, so a repeated sentence is skipped.
    if (text && !namesSomeone(text, allowed) && !out.some((q) => q.text === text)) out.push({ text, stars: r.rating, date: r.isoDate });
  }
  return out;
}

/**
 * How a figure stands against the other businesses: better, worse, or level. One rule for every comparison on screen:
 * green for better, red for worse, ink for level or nothing to compare, always with the words beside it.
 * `higherIsBetter` is false for complaints. Both figures are rounded as the page shows them first (lib/format.ts
 * percentPoints, one decimal of a star), so what the page says always matches what it shows. Shares under 2 points apart, and ratings
 * 0.1 star or less apart, count as level: too small a difference to call (Jackson, 28 Nov; the 2 points are a guess).
 */
export type Standing = "better" | "worse" | "level";

export function standing(value: number | null, others: number | null, higherIsBetter: boolean, kind: "share" | "rating" = "share"): Standing {
  if (value === null || others === null) return "level";
  const diff = kind === "share" ? percentPoints(value) - percentPoints(others) : Math.round(value * 10) - Math.round(others * 10);
  if (kind === "share" ? Math.abs(diff) < 2 : Math.abs(diff) <= 1) return "level";
  return diff > 0 === higherIsBetter ? "better" : "worse";
}

/** The words that go with a standing, with the competitors' figure: "Better than competitors' 4%". */
export function standingWords(s: Standing, others: string | null): string {
  if (others === null) return "No competitors to compare with";
  return `${s === "better" ? "Better than" : s === "worse" ? "Worse than" : "Similar to"} competitors' ${others}`;
}

/**
 * The complaint a business page leads with. The one chosen on the results page, when there is one. Else the biggest
 * weakness: the complaint furthest above the competitor average, from 2 mentions up so one review cannot lead. Else
 * the most mentioned. A complaint every competitor also gets is a weak opening, so the gap counts, not the count.
 */
export type Focus = { fact: ComplaintFact; reason: "chosen" | "gap" | "most" };

export function focusComplaint(cmp: Comparison, chosenId: string | null): Focus | null {
  const chosen = chosenId ? cmp.complaints.find((c) => c.id === chosenId) : undefined;
  if (chosen) return { fact: chosen, reason: "chosen" };
  const gaps = cmp.complaints
    .filter((c) => c.count >= 2 && c.others !== null && standing(c.share, c.others, false) === "worse")
    .sort((a, b) => b.share - b.others! - (a.share - a.others!));
  if (gaps[0]) return { fact: gaps[0], reason: "gap" };
  return cmp.complaints[0] ? { fact: cmp.complaints[0], reason: "most" } : null;
}

/** The heading for a focus: what it is, in the marketer's terms. */
export function focusTitle(focus: Focus): string {
  return focus.reason === "gap" ? "Their biggest weakness" : focus.reason === "chosen" ? "The complaint you chose" : "Their most common complaint";
}
