/**
 * Which businesses of a search get read. A search keeps every business Google returned (160 to 187 for plumbers in
 * Austin, 25 to 27 Nov), and reading one costs 1 credit, so the app reads them in batches, in Google's order, inside
 * the review-count range the user sets on the results page. No server code here: the results page uses it too.
 */
import type { KeptBusiness, SavedSearch } from "./search";

/** Review counts a business must have to be shown and read. No maximum when `max` is null. */
export type ReviewRange = { min: number; max: number | null };

export function inRange(reviewCount: number, range: ReviewRange): boolean {
  return (
    reviewCount >= range.min && (range.max === null || reviewCount <= range.max)
  );
}

/** "10-3000", or "10-" for no maximum, for the page address. */
export function formatRange(range: ReviewRange): string {
  return `${range.min}-${range.max ?? ""}`;
}

/** A range from the page address, or the fallback when it is missing or not two whole numbers in order. */
export function parseRange(
  value: string | null,
  fallback: ReviewRange,
): ReviewRange {
  const m = /^(\d{1,7})-(\d{0,7})$/.exec(value ?? "");
  if (!m) return fallback;
  const min = Number(m[1]);
  const max = m[2] === "" ? null : Number(m[2]);
  return max !== null && max < min ? fallback : { min, max };
}

/**
 * The businesses the user asked to read. A search saved before 27 Nov has no list: its kept businesses were already
 * cut to 20 inside the old range, so all of them count as asked for.
 */
export function wantedIndexes(search: SavedSearch): number[] {
  return search.wanted ?? search.kept.map((k) => k.index);
}

/** The next `count` businesses to read, in Google's order: inside the range, and not asked for or read yet. */
export function nextToRead(
  kept: KeptBusiness[],
  done: Set<number>,
  range: ReviewRange,
  count: number,
): number[] {
  return kept
    .filter(
      (k) => !done.has(k.index) && inRange(k.business.reviewCount, range),
    )
    .slice(0, count)
    .map((k) => k.index);
}
