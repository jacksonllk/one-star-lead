/**
 * One search, in steps (spec section 4). The app runs them from the browser, so no server request waits on more
 * than one context.dev call:
 * 1. `findBusinesses`: one Maps call, then the filter. Saved as the search.
 * 2. `pullLead`: one business's newest reviews, kept for the last 2 years and sorted into themes. Saved per business.
 * The browser asks for each business in turn, 2 at a time (lib/queue.ts), and the list fills in as they arrive.
 * Pages compute every stat for the period the user picks, so changing the period never calls the API.
 */
import { randomUUID } from "node:crypto";
import { APIError } from "context.dev";
import type { Classifier } from "./classifier";
import { pullNewestReviews, searchBusinesses, type ScrapeApi } from "./context";
import { filterBusinesses, isBad, prepareReviews } from "./filter";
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
  /** Every other review from the last 2 years, newest first: day and stars only. */
  otherRatings: RatingOnly[];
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
 */
export const RESULT_VERSION = 3;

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
  /** Every business that passed the filter, in Google's order. */
  kept: KeptBusiness[];
  skipped: Skipped[];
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
  return !!r && r.version === RESULT_VERSION && typeof r.id === "string" && Array.isArray(r.kept);
}

/** True for one business's saved step. */
export function isSavedLead(value: unknown): value is SavedLead {
  const v = value as { lead?: Partial<LeadResult>; failed?: unknown } | null;
  return !!v && (v.failed === true || (Array.isArray(v.lead?.badReviews) && Array.isArray(v.lead?.otherRatings)));
}

const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** The store key for a search, so the same words in any case or spacing find the same saved result. */
export function searchKey(business: string, city: string): string {
  return `search:${clean(business)}|${clean(city)}`;
}

/** The store key for one business of one run of a search. */
export function leadKey(searchId: string, index: number): string {
  return `lead:${searchId}:${index}`;
}

/** A 429 from context.dev becomes a RetryLater, so the queue waits for the time it asks. */
async function withRateLimit<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof APIError && error.status === 429) {
      throw new RetryLater(retryAfterSeconds(error.headers?.get("retry-after")));
    }
    throw error;
  }
}

/** Wraps the API so every response's reported credit use is added up. The total goes to the server log only. */
function countingCredits(api: ScrapeApi): { api: ScrapeApi; total: () => number } {
  let credits = 0;
  return {
    api: {
      scrape: async (body) => {
        const response = await api.scrape(body);
        credits += response.key_metadata?.credits_consumed ?? 0;
        return response;
      },
    },
    total: () => credits,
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

  const found = await withRateLimit(() => searchBusinesses(counter.api, business, city));
  const { kept, skipped } = filterBusinesses(found, settings);
  console.info(`[one-star-lead] search "${business} in ${city}": ${counter.total()} credits for the business list, as reported by context.dev`);

  return {
    version: RESULT_VERSION,
    id: randomUUID(),
    business: business.trim(),
    city: city.trim(),
    typeId: type.id,
    typeLabel: type.label,
    listed,
    createdAt: now.toISOString(),
    // Positions count only kept businesses, so the business pages are numbered 1, 2, 3 with no gaps.
    kept: kept.map((business, i) => ({ index: i + 1, business })),
    skipped,
  };
}

/** Splits a business's recent reviews: bad ones keep every field, the rest keep only their day and stars. */
export function splitReviews(reviews: Review[]): { badReviews: Review[]; otherRatings: RatingOnly[] } {
  const badReviews: Review[] = [];
  const otherRatings: RatingOnly[] = [];
  for (const r of reviews) {
    if (isBad(r)) badReviews.push(r);
    else if (r.rating !== null && r.isoDate !== null) otherRatings.push([r.isoDate.slice(0, 10), r.rating]);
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

  const raw = await withRateLimit(() => pullNewestReviews(counter.api, kept.business, settings.reviewsPulled));
  const { badReviews, otherRatings } = splitReviews(prepareReviews(raw, now, settings));
  const { labels, evidence } = await classify(
    badReviews.filter((r) => r.text.trim() !== ""),
    type,
  );
  // When the pull came back full, older reviews exist that were not read: the counts reach back only this far.
  const hitLimit = raw.length >= settings.reviewsPulled;
  const oldest = raw.map((r) => r.isoDate).filter((d): d is string => d !== null).sort()[0] ?? null;
  console.info(
    `[one-star-lead] search "${search.business} in ${search.city}", business ${kept.index}: ${counter.total()} credits for ${raw.length} reviews, as reported by context.dev`,
  );
  return { index: kept.index, business: kept.business, badReviews, otherRatings, coverageStart: hitLimit ? oldest : null, labels, evidence };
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
  const pulled = await runQueue(search.kept, (kept) => pullLead({ ...options, search, kept }), { concurrency: 2 });
  const leads: LeadResult[] = [];
  const failed: number[] = [];
  for (const [i, result] of pulled.entries()) {
    if (result.ok) leads.push(result.value);
    else failed.push(search.kept[i].index);
  }
  return { ...search, leads, failed };
}
