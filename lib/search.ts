/**
 * One search, in steps (spec section 4). The app runs them from the browser, so no server request waits on more
 * than one context.dev call:
 * 1. `findBusinesses`: one Maps call, then the filter. Saved as the search, with every business Google returned and
 *    the first batch to read (lib/range.ts).
 * 2. `pullLead`: one business's newest reviews, kept for the last 2 years and sorted into themes. Saved per business.
 * The browser asks for each business it was asked to read, 2 at a time (app/ui/reading.ts), and the list fills in as
 * they arrive. "Read the next" on the results page adds another batch.
 * Pages compute every stat for the period the user picks, so changing the period never calls the API.
 */
import { randomUUID } from "node:crypto";
import { APIError } from "context.dev";
import type { Classifier } from "./classifier";
import { pullReviews, searchBusinesses, type ScrapeApi } from "./context";
import { filterBusinesses, isBad, prepareReviews } from "./filter";
import { readPraise, type PraiseQuote } from "./praise";
import { nextToRead, wantedIndexes } from "./range";
import { businessWords, cityWords } from "./search-words";
import type { Evidence } from "./keywords";
import type { Labels } from "./pitch";
import { retryAfterSeconds, RetryLater, runQueue } from "./queue";
import type { Settings } from "./settings";
import { businessTypeById, businessTypeFor } from "./themes";
import type { Business, RatingOnly, Review, Skipped } from "./types";

export type LeadResult = {
  /** Position in Google's results, from 1. The business page address uses it, so it never changes with sorting. */
  index: number;
  business: Business;
  /** Bad reviews (1 or 2 stars) from the last 2 years, newest first, with their text. */
  badReviews: Review[];
  /** Every other review from the last 2 years, newest first: day, stars and what it praises. */
  otherRatings: RatingOnly[];
  /** A few quotes per praise id, newest first, naming no one (lib/praise.ts). */
  praiseQuotes: Record<string, PraiseQuote[]>;
  /** The oldest review pulled, when the pull hit its limit and older reviews exist. Null when every review was read. */
  coverageStart: string | null;
  labels: Labels;
  evidence: Evidence;
};

/**
 * The shape of a saved search. Bump it whenever that shape changes: a saved search from an older version is then treated
 * as out of date, and its page offers to run the search again instead of reading fields that are not there.
 * 2 (24 Nov): each business keeps its newest reviews for the period stats.
 * 3 (25 Nov): businesses arrive one at a time and are saved separately. Only bad reviews keep their fields.
 * 4 (25 Nov): good reviews carry their praise, and each business keeps a few praise quotes.
 */
export const RESULT_VERSION = 4;

/** One business that passed the filter. Its reviews have not been read yet. */
export type KeptBusiness = { index: number; business: Business };

/** What the search step saves: the businesses to read, without their reviews. */
export type SavedSearch = {
  version: number;
  /** New for every run, so a business saved by an earlier run of the same search is never mixed in. */
  id: string;
  /** As the user typed them. */
  business: string;
  city: string;
  typeId: string;
  typeLabel: string;
  /** False when the search matched no listed business type and the general themes were used. */
  listed: boolean;
  createdAt: string;
  /** Set by Refresh: every business is read again, never taken from another search's copy. */
  fresh?: boolean;
  /** Every business that passed the filter, in Google's order. */
  kept: KeptBusiness[];
  skipped: Skipped[];
  /**
   * Indexes of the businesses to read: the first batch inside the starting range, then each batch the user asks for.
   * Missing on searches saved before 27 Nov, whose kept list was already cut to 20: all of those are read.
   */
  wanted?: number[];
};

/** What one business's step saves: its reviews, or the fact that they could not be read. */
export type SavedLead = { lead: LeadResult } | { failed: true };

/** A search as the pages show it: the saved search plus every business read so far. */
export type SearchResult = SavedSearch & {
  leads: LeadResult[];
  /** Indexes of businesses whose reviews could not be read. They are left out of the list. */
  failed: number[];
};

/** True for a saved search this version of the app can read. Anything else counts as out of date. */
export function isCurrentSearch(value: unknown): value is SavedSearch {
  const r = value as Partial<SavedSearch> | null;
  return (
    !!r &&
    r.version === RESULT_VERSION &&
    typeof r.id === "string" &&
    Array.isArray(r.kept)
  );
}

/** True for one business's saved step. */
export function isSavedLead(value: unknown): value is SavedLead {
  const v = value as { lead?: Partial<LeadResult>; failed?: unknown } | null;
  return (
    !!v &&
    (v.failed === true ||
      (Array.isArray(v.lead?.badReviews) &&
        Array.isArray(v.lead?.otherRatings) &&
        !!v.lead?.praiseQuotes))
  );
}

/**
 * The store keys for one owner's search. Words that mean the same search find the same saved result: case, spacing,
 * punctuation, singular or plural, and a US state's name or code. "Austin" and "Austin, TX" stay different searches.
 */
export function searchKeys(
  owner: string,
  business: string,
  city: string,
): string[] {
  return [`search:${owner}:${businessWords(business)}|${cityWords(city)}`];
}

/** Where a search is saved. */
export function searchKey(
  owner: string,
  business: string,
  city: string,
): string {
  return searchKeys(owner, business, city)[0];
}

/**
 * The store key for one owner's copy of a business's reviews, by Google place ID and business type (the type decides
 * its complaint list). Another search by the same owner reuses it, whatever its wording.
 */
export function businessKeys(
  owner: string,
  typeId: string,
  placeId: string,
): string[] {
  return [`lead:${owner}:${typeId}:${placeId}`];
}

/** The store key for one business of one run of a search: its reviews or its failed read, kept with the search. */
export function leadKey(searchId: string, index: number): string {
  return `lead:${searchId}:${index}`;
}

/**
 * Where another wording of a saved search points to it, such as "Austin" to "Austin, TX" when both found the same
 * businesses. Searching that wording again then opens the saved search at no cost.
 */
export function aliasKey(
  owner: string,
  business: string,
  city: string,
): string {
  return `alias:${owner}:${businessWords(business)}|${cityWords(city)}`;
}

/** Share of businesses two searches must have in common to count as one search: 15 of 20. */
export const SAME_RESULTS_SHARE = 0.75;
/**
 * Only the top of each list counts. Whole lists of 160 to 187 differ more far down: "plumbers" and "plumbing" in Austin
 * shared 73% of all businesses but 17 of their top 20, and unrelated searches shared none (saved lists, 25 to 27 Nov).
 */
export const SAME_RESULTS_TOP = 20;

/**
 * True when two searches found mostly the same businesses at the top of Google's list, by place ID, for the same kind
 * of business. "Plumbers in Austin" and "plumbers in Austin, TX" found 16 of the same top 20, so they are one search.
 */
export function sameResults(a: SavedSearch, b: SavedSearch): boolean {
  if (a.typeId !== b.typeId) return false;
  // Unlisted kinds share the general themes, so their words must match too: "tattoo" is not "barber".
  if (!a.listed && businessWords(a.business) !== businessWords(b.business))
    return false;
  const topA = a.kept.slice(0, SAME_RESULTS_TOP);
  const topB = b.kept.slice(0, SAME_RESULTS_TOP);
  const fewer = Math.min(topA.length, topB.length);
  if (fewer === 0) return false;
  const ids = new Set(topA.map((k) => k.business.placeId));
  const common = topB.filter((k) => ids.has(k.business.placeId)).length;
  return common >= Math.ceil(fewer * SAME_RESULTS_SHARE);
}

/** A 429 from context.dev becomes a RetryLater, so the queue waits for the time it asks. */
async function withRateLimit<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof APIError && error.status === 429) {
      throw new RetryLater(
        retryAfterSeconds(error.headers?.get("retry-after")),
      );
    }
    throw error;
  }
}

/**
 * Wraps the API so every response's reported credit use is added up, for the server log only. MCP answers (the
 * sign-in path) report no credits, so those calls are counted as calls, never as 0 credits.
 */
function countingCredits(api: ScrapeApi): {
  api: ScrapeApi;
  describe: () => string;
} {
  let credits = 0;
  let calls = 0;
  let unreported = 0;
  return {
    api: {
      capped: api.capped,
      scrape: async (body) => {
        const response = await api.scrape(body);
        calls += 1;
        const used = response.key_metadata?.credits_consumed;
        if (typeof used === "number") credits += used;
        else unreported += 1;
        return response;
      },
    },
    describe: () =>
      unreported === 0
        ? `${credits} credits (as reported by context.dev)`
        : `${calls} calls (credit use not reported for ${unreported}, see the context.dev request log)`,
  };
}

/** Step 1: one Maps call, then the filter. */
export async function findBusinesses(options: {
  api: ScrapeApi;
  business: string;
  city: string;
  settings: Settings;
  now?: Date;
}): Promise<SavedSearch> {
  const { business, city, settings } = options;
  const now = options.now ?? new Date();
  const { type, listed } = businessTypeFor(business);
  const counter = countingCredits(options.api);

  const found = await withRateLimit(() =>
    searchBusinesses(counter.api, business, city),
  );
  const { kept: passed, skipped } = filterBusinesses(found);
  console.info(
    `[one-star-lead] search "${business} in ${city}": ${counter.describe()} for the business list`,
  );

  // Positions count only kept businesses, so the business pages are numbered 1, 2, 3 with no gaps.
  const kept = passed.map((business, i) => ({ index: i + 1, business }));
  return {
    version: RESULT_VERSION,
    id: randomUUID(),
    business: business.trim(),
    city: city.trim(),
    typeId: type.id,
    typeLabel: type.label,
    listed,
    createdAt: now.toISOString(),
    kept,
    skipped,
    wanted: nextToRead(
      kept,
      new Set(),
      { min: settings.minReviews, max: settings.maxReviews },
      settings.readBatch,
    ),
  };
}

/**
 * Splits a business's recent reviews: bad ones keep every field, the rest keep their day and stars, plus their praise
 * from `praise` (lib/praise.ts) when they were long enough to read.
 */
export function splitReviews(
  reviews: Review[],
  praise = new Map<string, string>(),
): { badReviews: Review[]; otherRatings: RatingOnly[] } {
  const badReviews: Review[] = [];
  const otherRatings: RatingOnly[] = [];
  for (const r of reviews) {
    if (isBad(r)) badReviews.push(r);
    else if (r.rating !== null && r.isoDate !== null) {
      const tags = praise.get(r.id);
      otherRatings.push(
        tags === undefined
          ? [r.isoDate.slice(0, 10), r.rating]
          : [r.isoDate.slice(0, 10), r.rating, tags],
      );
    }
  }
  return { badReviews, otherRatings };
}

/** Step 2, for one business: its newest reviews, kept for the last 2 years and sorted into themes. Throws RetryLater on a 429. */
export async function pullLead(options: {
  api: ScrapeApi;
  search: SavedSearch;
  kept: KeptBusiness;
  settings: Settings;
  classify: Classifier;
  now?: Date;
}): Promise<LeadResult> {
  const { search, kept, settings, classify } = options;
  const now = options.now ?? new Date();
  const type = businessTypeById(search.typeId);
  const counter = countingCredits(options.api);

  const { reviews: raw, coveredSince } = await withRateLimit(() =>
    pullReviews(counter.api, kept.business, settings.reviewsPulled),
  );
  // Praise is read from the full text before prepareReviews drops the text of good reviews.
  const prepared = prepareReviews(raw, now, settings);
  const fullText = new Map(raw.map((r) => [r.id, r]));
  const { tags, quotes: praiseQuotes } = readPraise(
    prepared.map((r) => fullText.get(r.id) ?? r),
    [kept.business.name, search.city],
  );
  const { badReviews, otherRatings } = splitReviews(prepared, tags);
  const { labels, evidence } = await classify(
    badReviews.filter((r) => r.text.trim() !== ""),
    type,
  );
  console.info(
    `[one-star-lead] search "${search.business} in ${search.city}", business ${kept.index}: ${counter.describe()} for ${raw.length} reviews`,
  );
  return {
    index: kept.index,
    business: kept.business,
    badReviews,
    otherRatings,
    praiseQuotes,
    // When older reviews exist that were not read, the counts reach back only this far.
    coverageStart: coveredSince,
    labels,
    evidence,
  };
}

/**
 * Both steps in one call, 2 businesses at a time. For tests and scripts only: the app runs the steps from the
 * browser, so a long search never sits in one server request.
 */
export async function runSearch(options: {
  api: ScrapeApi;
  business: string;
  city: string;
  settings: Settings;
  classify: Classifier;
  now?: Date;
}): Promise<SearchResult> {
  const search = await findBusinesses(options);
  const wanted = new Set(wantedIndexes(search));
  const toRead = search.kept.filter((k) => wanted.has(k.index));
  const pulled = await runQueue(
    toRead,
    (kept) => pullLead({ ...options, search, kept }),
    { concurrency: 2 },
  );
  const leads: LeadResult[] = [];
  const failed: number[] = [];
  for (const [i, result] of pulled.entries()) {
    if (result.ok) leads.push(result.value);
    else failed.push(toRead[i].index);
  }
  return { ...search, leads, failed };
}
