/**
 * The context.dev calls this app makes, through a narrow interface.
 * Tests pass a fake with the same shape, so CI never calls the live API.
 * Every call is a `POST /web/scrape` with a prebuilt parser and the app tag.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ContextDev from "context.dev";
import type { WebScrapeParams } from "context.dev/resources";
import { toBusinesses, toReviews, type ParsedOutput } from "./adapter";
import type { Business, Review } from "./types";

/** The longest one context.dev call may take. The slowest normal reviews pull measured 46 s (25 Nov). */
export const CALL_LIMIT_MS = 90_000;

/** Every request carries this tag, so usage traces to this app. */
export const APP_TAG = "one-star-lead";

export type ScrapeApi = {
  /**
   * `key_metadata.credits_consumed` is the credit use context.dev reports for the call. `cut` is true when the
   * server shortened the response (the MCP path, lib/context-mcp.ts).
   */
  scrape(body: WebScrapeParams): PromiseLike<{ parsed: ParsedOutput; key_metadata?: { credits_consumed: number }; cut?: boolean }>;
  /** True for the MCP path, whose responses are cut at about 80,000 characters (about 65 reviews). */
  capped?: boolean;
};

/** A client for one key: the visitor's, or the server's own for self-hosters and the ready examples. */
export function createScrapeApi(apiKey: string): ScrapeApi {
  // One retry at most: the visitor is waiting on this request.
  const client = new ContextDev({ apiKey, maxRetries: 1 });
  // A hard stop per call, retries included. On 25 Nov two calls hung for 7.2 minutes although the SDK's own
  // timeout is 1 minute. The page then shows the business as not read, and the next one starts.
  const api: ScrapeApi = { scrape: (body) => client.web.scrape(body, { signal: AbortSignal.timeout(CALL_LIMIT_MS) }) };
  return savingResponsesOn() ? withSavedResponses(api, SAVED_RESPONSES_DIR) : api;
}

/**
 * Where SAVE_RESPONSES writes. Git ignores this folder because the files hold Google's review text and reviewer details.
 */
export const SAVED_RESPONSES_DIR = "tests/fixtures/local";

/**
 * A developer switch, off by default. SAVE_RESPONSES=true saves each live response once, so code can be fixed and
 * tuned on real data without paying for the same search again. It never runs in production.
 */
export function savingResponsesOn(env: Record<string, string | undefined> = process.env): boolean {
  return env.SAVE_RESPONSES === "true" && env.NODE_ENV !== "production";
}

/**
 * Writes each response to `dir` with the request that produced it. An existing file is kept, so the first real
 * response stays the fixed input for offline runs. Delete a file to save that request again. A failed write is
 * logged and never fails the search.
 */
export function withSavedResponses(api: ScrapeApi, dir: string): ScrapeApi {
  return {
    capped: api.capped,
    async scrape(body) {
      const response = await api.scrape(body);
      const path = join(dir, savedResponseName(body));
      try {
        if (!existsSync(path)) {
          mkdirSync(dir, { recursive: true });
          const saved = { savedAt: new Date().toISOString(), request: body, response };
          writeFileSync(path, JSON.stringify(saved, null, 2));
          console.info(`Saved the context.dev response to ${path}.`);
        }
      } catch (error) {
        console.error(`Could not save the context.dev response to ${path}.`, error);
      }
      return response;
    },
  };
}

/**
 * The file name for one request: the parser, the search words when the URL has them, and a hash of the whole
 * request. The same request always gets the same name. Example: google-maps-plumbers-in-austin-tx-1a2b3c4d5e6f.json.
 */
export function savedResponseName(body: WebScrapeParams): string {
  const parser = body.parseParams && "parser" in body.parseParams ? body.parseParams.parser : "scrape";
  const words = decodeURIComponent(new URL(body.url).pathname.match(/\/maps\/search\/([^/]+)/)?.[1] ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 12);
  return [parser, words, hash].filter(Boolean).join("-") + ".json";
}

/** The Google Maps search URL for "<business> in <city>", such as "plumbers in Austin, TX". */
export function mapsSearchUrl(business: string, city: string): string {
  const query = `${business.trim()} in ${city.trim()}`.replace(/\s+/g, " ");
  return `https://www.google.com/maps/search/${encodeURIComponent(query).replace(/%20/g, "+")}/`;
}

/** Up to 20 businesses for "<business> in <city>". */
export async function searchBusinesses(api: ScrapeApi, business: string, city: string): Promise<Business[]> {
  const response = await api.scrape({
    url: mapsSearchUrl(business, city),
    formats: { parse: true },
    parseParams: { type: "prebuilt", parser: "google-maps" },
    tags: [APP_TAG],
  });
  return toBusinesses(response.parsed);
}

const reviewsCall = (business: Business, limit: number, sort: "newest" | "lowest"): WebScrapeParams => ({
  url: business.reviewsUrl,
  formats: { parse: true },
  parseParams: { type: "prebuilt", parser: "google-maps-reviews", sort, limit },
  tags: [APP_TAG],
});

/**
 * The business's newest reviews, up to `limit`, stripped of reviewer data, and the day they reach back to when older
 * reviews exist that were not read (null when every review was read).
 *
 * On the regular API this is one call, whatever the limit. On the capped MCP path (signed-in visitors) a busy
 * business's newest reviews are cut at about 65, so a second call adds its lowest-rated reviews: together they caught
 * 96% of the recent bad reviews and every lead in an offline test on 59 saved businesses (27 Nov 2026). The second call
 * runs only when the first was cut, so a quiet business still costs 1 credit.
 */
export async function pullReviews(
  api: ScrapeApi,
  business: Business,
  limit: number,
): Promise<{ reviews: Review[]; coveredSince: string | null }> {
  const newest = await api.scrape(reviewsCall(business, limit, "newest"));
  const reviews = toReviews(newest.parsed);
  const oldestDay = (list: Review[]) =>
    list.map((r) => r.isoDate).filter((d): d is string => d !== null).sort()[0] ?? null;
  const partial = newest.cut === true || reviews.length >= limit;
  const coveredSince = partial ? oldestDay(reviews) : null;
  if (!(api.capped && newest.cut)) return { reviews, coveredSince };
  const lowest = toReviews((await api.scrape(reviewsCall(business, limit, "lowest"))).parsed);
  const seen = new Set(reviews.map((r) => r.id));
  return { reviews: [...reviews, ...lowest.filter((r) => !seen.has(r.id))], coveredSince };
}
