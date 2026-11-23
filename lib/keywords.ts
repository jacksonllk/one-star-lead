/**
 * The review classifier: labels each bad review with themes from themes.json, with no model call.
 * Written once, shipped in the app, and the same for every search.
 *
 * A theme's keywords are either phrases or patterns:
 * - A phrase matches as whole words, ignoring case. Its last word may take a plural "s" or "es"
 *   ("voicemail" matches "voicemails").
 * - An entry starting with "re:" is a regular expression over the normalised text, for numbers and
 *   word choices ("waited 2 hours", "called them 5 times").
 * A match right after a negation ("no hidden fees", "not rude at all") does not count, unless the
 * keyword itself starts with the negation ("never called back").
 * Each label keeps the words that matched, so the screen can show why a review counted.
 * Reviews are read in Google's English translation when there is one.
 */
import type { Labels } from "./pitch";
import type { BusinessType } from "./themes";
import type { Review } from "./types";

/** The words that matched, per review and theme name. */
export type Evidence = Record<string, Record<string, string>>;

const NEGATIONS = new Set(["no", "not", "never", "without", "wasn't", "weren't", "isn't", "aren't", "didn't", "don't", "doesn't", "zero"]);

/**
 * Lower case, straight apostrophes, and only the characters keywords use, with single spaces between words.
 * Sentence ends, commas and brackets become " | ", so no phrase or negation reaches across them.
 */
export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[!?;:,()"\n]+/g, " | ")
    .replace(/\.+(?=\s|$)/g, " | ")
    .replace(/[^a-z0-9'/&$£€.|-]+/g, " ")
    .replace(/(^|\s)-+|-+(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const BEFORE = "(?<![a-z0-9'$£€])";
const AFTER = "(?![a-z0-9'])";

type Matcher = { pattern: RegExp; startsNegated: boolean };

function compile(keyword: string): Matcher | null {
  const k = keyword.trim();
  if (!k) return null;
  if (k.startsWith("re:")) {
    const source = k.slice(3).trim();
    return { pattern: new RegExp(`${BEFORE}(?:${source})${AFTER}`, "g"), startsNegated: NEGATIONS.has(source.split(/[\s(|]/)[0]) };
  }
  const words = normaliseText(k).split(" ");
  const last = words.pop()!;
  const body = [...words.map(escape), `${escape(last)}(?:s|es)?`].join(" ");
  return { pattern: new RegExp(`${BEFORE}${body}${AFTER}`, "g"), startsNegated: NEGATIONS.has(words[0] ?? last) };
}

/** True when one of the 3 words before `index`, in the same sentence, is a negation. "Not only" is not a negation. */
function negatedAt(text: string, index: number): boolean {
  const words = text.slice(0, index).trim().split(" ");
  const before = words.slice(words.lastIndexOf("|") + 1).slice(-3);
  return before.some((w, i) => NEGATIONS.has(w) && !(w === "not" && before[i + 1] === "only"));
}

const cache = new Map<string, Matcher | null>();
const matcher = (keyword: string) => {
  if (!cache.has(keyword)) cache.set(keyword, compile(keyword));
  return cache.get(keyword)!;
};

/** The first words in `text` that match one of the keywords, or null. */
export function findMatch(text: string, keywords: string[]): string | null {
  for (const keyword of keywords) {
    const m = matcher(keyword);
    if (!m) continue;
    m.pattern.lastIndex = 0;
    for (let hit = m.pattern.exec(text); hit; hit = m.pattern.exec(text)) {
      if (m.startsNegated || !negatedAt(text, hit.index)) return hit[0];
      if (hit[0].length === 0) m.pattern.lastIndex++;
    }
  }
  return null;
}

/** Labels and evidence for every review. A review that matches nothing gets no label, so it counts as off topic. */
export function labelByKeywords(reviews: Review[], business: BusinessType): { labels: Labels; evidence: Evidence } {
  const themes = [...business.themes, ...business.shared];
  const labels: Labels = {};
  const evidence: Evidence = {};
  for (const review of reviews) {
    const text = normaliseText(review.textEnglish ?? review.text);
    for (const theme of themes) {
      const hit = findMatch(text, theme.keywords);
      if (hit === null) continue;
      (labels[review.id] ??= []).push(theme.name);
      (evidence[review.id] ??= {})[theme.name] = hit;
    }
  }
  return { labels, evidence };
}
