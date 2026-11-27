/**
 * Maps context.dev parser output to the app's types. This is the only file that knows those shapes,
 * so a shape change is a one-file fix.
 * Shapes: context-dev-docs/pages/scrape/prebuilt-parsers/google-maps.md and google-maps-reviews.md.
 *
 * Reviewer data never leaves this file: `user`, `link`, `media` and `details` are dropped here, before anything is
 * cached or shown. The owner's reply text is kept for the private view (27 Nov, Jackson OK). It can contain the
 * business's phone or email, so the share view and the public demo never show it.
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

/**
 * A reply's relative date ("16 hours ago", "a week ago", "3 months ago") as an approximate day, counted back from `now`,
 * with how precise it is. Google gives replies no exact date (google-maps-reviews.md). Null for anything else.
 */
export function replyWhen(
  relative: unknown,
  now: Date,
): { date: string; precision: "day" | "week" | "month" | "year" } | null {
  if (typeof relative !== "string") return null;
  const m = /^(a|an|\d+)\s+(minute|hour|day|week|month|year)s?\s+ago$/i.exec(relative.trim());
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : 1;
  const unit = m[2].toLowerCase();
  const d = new Date(now);
  if (unit === "minute") d.setUTCMinutes(d.getUTCMinutes() - n);
  else if (unit === "hour") d.setUTCHours(d.getUTCHours() - n);
  else if (unit === "day") d.setUTCDate(d.getUTCDate() - n);
  else if (unit === "week") d.setUTCDate(d.getUTCDate() - 7 * n);
  else if (unit === "month") d.setUTCMonth(d.getUTCMonth() - n);
  else d.setUTCFullYear(d.getUTCFullYear() - n);
  const precision =
    unit === "minute" || unit === "hour" || unit === "day" ? "day" : (unit as "week" | "month" | "year");
  return { date: d.toISOString().slice(0, 10), precision };
}

/** Reviews from a `google-maps-reviews` pull. Only the fields in `Review` survive. */
export function toReviews(parsed: ParsedOutput, now: Date = new Date()): Review[] {
  const reviews = dataOf(parsed, "google-maps-reviews").reviews;
  if (!Array.isArray(reviews)) return [];
  const out: Review[] = [];
  for (const r of reviews as Record<string, unknown>[]) {
    const id = str(r.id);
    if (!id) continue;
    const response = r.response as { snippet?: unknown; date?: unknown } | undefined;
    out.push({
      id,
      rating: num(r.rating),
      isoDate: str(r.isoDate),
      text: typeof r.snippet === "string" ? r.snippet : "",
      textEnglish: str(r.translatedSnippet),
      language: str(r.language),
      ownerReplied: typeof response?.snippet === "string" && response.snippet.trim() !== "",
      ownerReply: typeof response?.snippet === "string" && response.snippet.trim() !== "" ? response.snippet.trim() : null,
      ownerReplyWhen: response ? replyWhen(response.date, now) : null,
    });
  }
  return out;
}
