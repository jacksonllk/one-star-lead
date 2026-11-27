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
 * A bad review's words for the business page, in English when Google translated it, without any sentence that seems to
 * name a person (lib/names.ts). Empty when every sentence does.
 */
export function reviewWords(review: Review, allowed: Set<string>): string {
  return sentences(review.textEnglish ?? review.text)
    .filter((s) => !namesSomeone(s, allowed))
    .join(" ");
}

/**
 * An owner's reply for the business page, without a greeting to the reviewer ("Hi Sarah,") and without any sentence that
 * seems to name a person. Empty when nothing is left.
 */
export function replyWords(reply: string, allowed: Set<string>): string {
  const body = reply.replace(/^\s*(hi|hello|hey|dear|thanks|thank you)\s+[A-Z][\w'.-]*\s*[,!.:-]\s*/i, "");
  return sentences(body)
    .filter((s) => !namesSomeone(s, allowed))
    .join(" ");
}

/**
 * Where the words that put a review in a group sit in the text shown: [start, end], or null when they are not in it.
 * The saved match comes from a normalised copy of the review ("charged me $557", "rip off"), so punctuation and spaces
 * between its words may differ in the original ("rip-off").
 */
export function findMatch(text: string, matched: string | undefined): [number, number] | null {
  if (!matched) return null;
  const words = matched.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return null;
  const m = new RegExp(words.join("[^A-Za-z0-9$£€]+"), "i").exec(text);
  return m ? [m.index, m.index + m[0].length] : null;
}

/** Up to `count` quotes for one theme, each with the words that matched it, for showing them in bold. */
export function quotesWithMatch(
  reviews: Review[],
  labels: Record<string, string[]>,
  evidence: Record<string, Record<string, string>>,
  theme: string,
  allowed: Set<string>,
  count = 2,
): { text: string; matched: string | undefined }[] {
  const seen = new Set<string>();
  const out: { text: string; matched: string | undefined }[] = [];
  for (const r of reviews) {
    if (out.length >= count) break;
    if (!labels[r.id]?.includes(theme)) continue;
    const matched = evidence[r.id]?.[theme];
    const text = quoteFor(r, matched);
    if (seen.has(text) || namesSomeone(text, allowed)) continue;
    seen.add(text);
    out.push({ text, matched });
  }
  return out;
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
