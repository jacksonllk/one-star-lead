/**
 * The app's own data types. Only lib/adapter.ts knows context.dev's shapes and maps them to these.
 */

/** One business from a Google Maps search. */
export type Business = {
  placeId: string;
  name: string;
  rating: number | null;
  reviewCount: number;
  website: string | null;
  phone: string | null;
  address: string | null;
  /** Two-letter country code, or null when Google gives none (common for businesses that serve an area). */
  country: string | null;
  /** Feeds the reviews pull. */
  reviewsUrl: string;
  closed: boolean;
};

/**
 * One review, with every reviewer field removed.
 * Kept: rating, date, text, language and whether the owner replied. Never: the reviewer, the review link, photos or the reply text.
 */
export type Review = {
  id: string;
  rating: number | null;
  isoDate: string | null;
  /** The review in its original language. Empty for rating-only reviews. */
  text: string;
  /** Google's English translation, when there is one. */
  textEnglish: string | null;
  language: string | null;
  ownerReplied: boolean;
};

/**
 * A review that is not bad (3 to 5 stars), kept only for the period numbers: its day (YYYY-MM-DD), its stars and,
 * for a good review of 8 words or more, the praise ids it matched joined by commas ("" for none; lib/praise.ts).
 * A busy business keeps hundreds of these, so they stay this small.
 */
export type RatingOnly = [day: string, stars: number, praise?: string];

export type SkipReason = "closed" | "other_country" | "same_website" | "too_few_reviews" | "too_many_reviews";

export type Skipped = { name: string; reason: SkipReason };
