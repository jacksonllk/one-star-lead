/**
 * Short quotes for the business page (spec section 6): up to 15 words from a kept review, never the reviewer.
 * The quote is the sentence that holds the matched words, so it shows why the review counted.
 */
import { namesSomeone } from "./names";
import type { Review } from "./types";

export const MAX_QUOTE_WORDS = 15;

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The sentence holding `matched` (or the first sentence), cut to 15 words around the match. */
export function quoteFor(review: Review, matched?: string): string {
  const text = review.textEnglish ?? review.text;
  const all = sentences(text);
  const needle = matched?.toLowerCase();
  const sentence =
    (needle && all.find((s) => s.toLowerCase().includes(needle))) ||
    all[0] ||
    "";
  const words = sentence.split(" ");
  if (words.length <= MAX_QUOTE_WORDS) return sentence;

  // Keep the matched words in view: start a little before them.
  const at = needle
    ? words.findIndex((_, i) =>
        words.slice(i).join(" ").toLowerCase().startsWith(needle.split(" ")[0]),
      )
    : 0;
  const start = Math.max(0, Math.min(at - 3, words.length - MAX_QUOTE_WORDS));
  const cut = words
    .slice(start, start + MAX_QUOTE_WORDS)
    .join(" ")
    .replace(/[,;:]$/, "");
  return `${start > 0 ? "…" : ""}${cut}${start + MAX_QUOTE_WORDS < words.length ? "…" : ""}`;
}

/**
 * Up to `count` quotes for one theme, from the reviews labelled with it, newest first. A quote that seems to name a
 * person is skipped (lib/names.ts). `allowed` holds the business and city name words.
 */
export function quotesForTheme(
  reviews: Review[],
  labels: Record<string, string[]>,
  evidence: Record<string, Record<string, string>>,
  theme: string,
  allowed: Set<string>,
  count = 2,
): string[] {
  // Two reviews can read the same (or be cut to the same words): show each quote once.
  const quotes = new Set<string>();
  for (const r of reviews) {
    if (quotes.size >= count) break;
    if (!labels[r.id]?.includes(theme)) continue;
    const quote = quoteFor(r, evidence[r.id]?.[theme]);
    if (!namesSomeone(quote, allowed)) quotes.add(quote);
  }
  return [...quotes];
}
