/**
 * The context.dev calls this app makes, through a narrow interface.
 * Tests pass a fake with the same shape, so CI never calls the live API.
 * Every call is a `POST /web/scrape` with a prebuilt parser and the app tag.
 */
import ContextDev from "context.dev";
import type { WebScrapeParams } from "context.dev/resources";
import { toBusinesses, toReviews, type ParsedOutput } from "./adapter";
import type { Business, Review } from "./types";

/** Every request carries this tag, so usage traces to this app. */
export const APP_TAG = "one-star-lead";

export type ScrapeApi = {
  /** `key_metadata.credits_consumed` is the credit use context.dev reports for the call. */
  scrape(body: WebScrapeParams): PromiseLike<{ parsed: ParsedOutput; key_metadata?: { credits_consumed: number } }>;
};

/** A client for one key: the visitor's, or the server's own for self-hosters and the ready examples. */
export function createScrapeApi(apiKey: string): ScrapeApi {
  // One retry at most: the visitor is waiting on this request.
  const client = new ContextDev({ apiKey, maxRetries: 1 });
  return { scrape: (body) => client.web.scrape(body) };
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

/** The business's newest reviews, up to `limit`, stripped of reviewer data. One call, whatever the limit. */
export async function pullNewestReviews(api: ScrapeApi, business: Business, limit: number): Promise<Review[]> {
  const response = await api.scrape({
    url: business.reviewsUrl,
    formats: { parse: true },
    parseParams: { type: "prebuilt", parser: "google-maps-reviews", sort: "newest", limit },
    tags: [APP_TAG],
  });
  return toReviews(response.parsed);
}
