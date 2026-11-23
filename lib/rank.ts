/**
 * Ranks businesses by recent bad reviews (spec section 4, step 6).
 * The count is a lower bound: it comes from a sample of each business's lowest-rated reviews.
 */
import type { Business, Review } from "./types";

/** Below this many recent bad reviews, a business shows "Not enough recent bad reviews" and ranks last. */
export const ENOUGH_BAD_REVIEWS = 3;

export type Lead = {
  business: Business;
  badReviews: Review[];
  /** False when fewer than ENOUGH_BAD_REVIEWS recent bad reviews remain. */
  enough: boolean;
  /** Of the kept bad reviews, how many the owner replied to. */
  ownerReplied: number;
};

export function toLead(business: Business, badReviews: Review[]): Lead {
  return {
    business,
    badReviews,
    enough: badReviews.length >= ENOUGH_BAD_REVIEWS,
    ownerReplied: badReviews.filter((r) => r.ownerReplied).length,
  };
}

/** Most recent bad reviews first, then most reviews overall. Businesses without enough bad reviews go last. Ties keep Google's order. */
export function rankLeads(leads: Lead[]): Lead[] {
  return leads
    .map((lead, index) => ({ lead, index }))
    .sort(
      (a, b) =>
        Number(b.lead.enough) - Number(a.lead.enough) ||
        b.lead.badReviews.length - a.lead.badReviews.length ||
        b.lead.business.reviewCount - a.lead.business.reviewCount ||
        a.index - b.index,
    )
    .map(({ lead }) => lead);
}
