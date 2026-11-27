/**
 * What good reviews praise (themes.json "praise"): on time, fair prices, clear communication and so on.
 * Every good review of the last 2 years is read on the server, but only its tags and a few quotes are saved,
 * so the business page can show the whole picture for any period without carrying hundreds of review texts.
 */
import { findMatch, normaliseText } from "./keywords";
import { allowedNames, namesSomeone } from "./names";
import { quoteFor } from "./quotes";
import { THEMES } from "./themes";
import type { Review } from "./types";

export type PraiseTheme = { id: string; name: string; short: string; keywords: string[] };

export const PRAISE: PraiseTheme[] = THEMES.praise;

/** A good review shorter than this says too little to tag or quote, such as "Great service!". It still counts for stars. */
export const MIN_PRAISE_WORDS = 8;

/** Quotes kept per praise, newest first. The page shows the newest one in the chosen period. */
export const PRAISE_QUOTES_KEPT = 3;

export type PraiseQuote = { day: string; text: string };

const isGood = (r: Review) => r.rating !== null && r.rating >= 4;
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/**
 * Tags every good review with what it praises, and keeps up to PRAISE_QUOTES_KEPT quotes per praise.
 * `tags` maps a review id to its praise ids joined by commas, or "" when it matched none. Reviews too short to read
 * have no entry. `reviews` must be newest first.
 */
export function readPraise(
  reviews: Review[],
  names: string[],
): { tags: Map<string, string>; quotes: Record<string, PraiseQuote[]> } {
  const allowed = allowedNames(names);
  const tags = new Map<string, string>();
  const quotes: Record<string, PraiseQuote[]> = {};
  for (const review of reviews) {
    const text = review.textEnglish ?? review.text;
    if (!isGood(review) || wordCount(text) < MIN_PRAISE_WORDS) continue;
    const normal = normaliseText(text);
    const hits: string[] = [];
    for (const theme of PRAISE) {
      const matched = findMatch(normal, theme.keywords);
      if (matched === null) continue;
      hits.push(theme.id);
      const kept = (quotes[theme.id] ??= []);
      if (kept.length >= PRAISE_QUOTES_KEPT || !review.isoDate) continue;
      const quote = quoteFor(review, matched);
      // Keep only a quote that holds the praised words, of a useful length, naming no one.
      if (normaliseText(quote).includes(matched) && wordCount(quote) >= 4 && !namesSomeone(quote, allowed)) kept.push({ day: review.isoDate.slice(0, 10), text: quote });
    }
    tags.set(review.id, hits.join(","));
  }
  return { tags, quotes };
}
