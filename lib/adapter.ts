/**
 * Maps context.dev parser output to the app's types. This is the only file that knows those shapes,
 * so a shape change is a one-file fix.
 * Shapes: context-dev-docs/pages/scrape/prebuilt-parsers/google-maps.md and google-maps-reviews.md.
 *
 * Reviewer data never leaves this file: `user`, `link`, `media`, `details` and the owner's reply text are dropped
 * here, before anything is cached or shown. Owner replies can contain a phone number or an email.
 */
import type { Business, Review } from "./types";

/** The `parsed` block of a scrape response. */
export type ParsedOutput = {
  success: boolean | null;
  data: Record<string, unknown> | null;
  error_code?: string;
  message?: string;
};

export class ParseFailed extends Error {
  constructor(
    readonly parser: string,
    readonly code: string | undefined,
    message: string | undefined,
  ) {
    super(`${parser} parse failed${code ? ` (${code})` : ""}${message ? `: ${message}` : ""}`);
    this.name = "ParseFailed";
  }
}

function dataOf(parsed: ParsedOutput, parser: string): Record<string, unknown> {
  if (parsed.success !== true || !parsed.data) throw new ParseFailed(parser, parsed.error_code, parsed.message);
  return parsed.data;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Businesses from a `google-maps` search, in the order Google returned them. Records without a place ID or name are dropped. */
export function toBusinesses(parsed: ParsedOutput): Business[] {
  const results = dataOf(parsed, "google-maps").results;
  if (!Array.isArray(results)) return [];
  const businesses: Business[] = [];
  for (const r of results as Record<string, unknown>[]) {
    const placeId = str(r.place_id);
    const name = str(r.name);
    const reviewsUrl = str(r.google_reviews_url) ?? str(r.google_maps_url);
    if (!placeId || !name || !reviewsUrl) continue;
    businesses.push({
      placeId,
      name,
      rating: num(r.rating),
      reviewCount: num(r.number_of_reviews) ?? 0,
      website: str(r.website),
      phone: str(r.google_phone),
      address: str(r.address),
      country: str(r.country),
      reviewsUrl,
      closed: r.open_status !== null && r.open_status !== undefined,
    });
  }
  return businesses;
}

/** Reviews from a `google-maps-reviews` pull. Only the fields in `Review` survive. */
export function toReviews(parsed: ParsedOutput): Review[] {
  const reviews = dataOf(parsed, "google-maps-reviews").reviews;
  if (!Array.isArray(reviews)) return [];
  const out: Review[] = [];
  for (const r of reviews as Record<string, unknown>[]) {
    const id = str(r.id);
    if (!id) continue;
    const response = r.response as { snippet?: unknown } | undefined;
    out.push({
      id,
      rating: num(r.rating),
      isoDate: str(r.isoDate),
      text: typeof r.snippet === "string" ? r.snippet : "",
      textEnglish: str(r.translatedSnippet),
      language: str(r.language),
      ownerReplied: typeof response?.snippet === "string" && response.snippet.trim() !== "",
    });
  }
  return out;
}
