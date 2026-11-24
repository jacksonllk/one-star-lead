/**
 * One search, end to end (spec section 4): find businesses, filter, pull each one's newest reviews
 * (2 at a time, waiting when context.dev says to), keep the last 2 years, sort the bad ones into themes.
 * The result is plain data, saved in the store. Pages compute every stat from it for the period the user picks,
 * so changing the period never calls the API.
 */
import { APIError } from "context.dev";
import type { Classifier } from "./classifier";
import { pullNewestReviews, searchBusinesses, type ScrapeApi } from "./context";
import { filterBusinesses, isBad, prepareReviews } from "./filter";
import type { Evidence } from "./keywords";
import type { Labels } from "./pitch";
import { retryAfterSeconds, RetryLater, runQueue } from "./queue";
import type { Settings } from "./settings";
import { businessTypeFor } from "./themes";
import type { Business, Review, Skipped } from "./types";

export type LeadResult = {
  /** Position in Google's results, from 1. The business page address uses it, so it never changes with sorting. */
  index: number;
  business: Business;
  /** Reviews from the last 2 years, newest first. Only bad ones keep their text. */
  reviews: Review[];
  /** The oldest review pulled, when the pull hit its limit and older reviews exist. Null when every review was read. */
  coverageStart: string | null;
  labels: Labels;
  evidence: Evidence;
};

/**
 * The shape of a saved search. Bump it whenever that shape changes: a saved search from an older version is then treated
 * as out of date, and its page offers to run the search again instead of reading fields that are not there.
 * 2 (24 Nov): each business keeps its newest reviews for the period stats.
 */
export const RESULT_VERSION = 2;

export type SearchResult = {
  version: number;
  /** As the user typed them. */
  business: string;
  city: string;
  typeId: string;
  typeLabel: string;
  /** False when the search matched no listed business type and the general themes were used. */
  listed: boolean;
  createdAt: string;
  leads: LeadResult[];
  skipped: Skipped[];
  /** Businesses whose reviews could not be read. They are left out of the list. */
  failed: string[];
};

/** True for a saved search this version of the app can read. Anything else counts as out of date. */
export function isCurrentResult(value: unknown): value is SearchResult {
  const r = value as Partial<SearchResult> | null;
  return !!r && r.version === RESULT_VERSION && Array.isArray(r.leads) && r.leads.every((l) => Array.isArray(l?.reviews));
}

/** The store key for a search, so the same words in any case or spacing find the same saved result. */
export function searchKey(business: string, city: string): string {
  const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  return `search:${clean(business)}|${clean(city)}`;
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

export async function runSearch(options: {
  api: ScrapeApi;
  business: string;
  city: string;
  settings: Settings;
  classify: Classifier;
  now?: Date;
}): Promise<SearchResult> {
  const { business, city, settings, classify } = options;
  const now = options.now ?? new Date();
  const { type, listed } = businessTypeFor(business);
  const counter = countingCredits(options.api);
  const api = counter.api;

  const found = await withRateLimit(() => searchBusinesses(api, business, city));
  const { kept, skipped } = filterBusinesses(found, settings);

  const pulled = await runQueue(kept, (b) => withRateLimit(() => pullNewestReviews(api, b, settings.reviewsPulled)), {
    concurrency: 2,
  });

  const failed: string[] = [];
  const leads: LeadResult[] = [];
  for (const [i, result] of pulled.entries()) {
    if (!result.ok) {
      failed.push(kept[i].name);
      continue;
    }
    const raw = result.value;
    const reviews = prepareReviews(raw, now, settings);
    const bad = reviews.filter((r) => isBad(r) && r.text.trim() !== "");
    const { labels, evidence } = await classify(bad, type);
    // When the pull came back full, older reviews exist that were not read: the counts reach back only this far.
    const hitLimit = raw.length >= settings.reviewsPulled;
    const oldest = raw.map((r) => r.isoDate).filter((d): d is string => d !== null).sort()[0] ?? null;
    leads.push({ index: i + 1, business: kept[i], reviews, coverageStart: hitLimit ? oldest : null, labels, evidence });
  }

  console.info(`[one-star-lead] search "${business} in ${city}": ${counter.total()} credits, as reported by context.dev`);

  return {
    version: RESULT_VERSION,
    business: business.trim(),
    city: city.trim(),
    typeId: type.id,
    typeLabel: type.label,
    listed,
    createdAt: now.toISOString(),
    leads,
    skipped,
    failed,
  };
}
