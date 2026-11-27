/**
 * Turns a search's results into the businesses worth reading (spec section 4, step 2), and each business's reviews
 * into the recent bad ones (step 4). The review-count range is not applied here: the results page applies it, so the
 * user can change it without a new search (lib/range.ts).
 */
import type { Settings } from "./settings";
import sharedSites from "./shared-sites.json";
import type { Business, Review, Skipped } from "./types";

const SHARED_DOMAINS = new Set(sharedSites.domains);

/** The website's host without "www.", or null when there is no usable website. */
export function websiteDomain(website: string | null): string | null {
  if (!website) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
    return url.hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

/** True for social, directory and link-in-bio sites (shared-sites.json), including their subdomains. */
export function isSharedSite(domain: string): boolean {
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    if (SHARED_DOMAINS.has(parts.slice(i).join("."))) return true;
  }
  return false;
}

/** The domain that marks two results as the same business: their own website's domain. Shared sites never count. */
function ownDomain(website: string | null): string | null {
  const domain = websiteDomain(website);
  return domain && !isSharedSite(domain) ? domain : null;
}

/** The most common country among the results, ignoring results without one. Ties go to the first seen. */
export function mainCountry(businesses: Business[]): string | null {
  const counts = new Map<string, number>();
  for (const b of businesses) if (b.country) counts.set(b.country, (counts.get(b.country) ?? 0) + 1);
  let best: string | null = null;
  for (const [country, n] of counts) if (best === null || n > counts.get(best)!) best = country;
  return best;
}

/**
 * Skips closed businesses, results in another country (a city name such as Leeds exists in the UK and the US,
 * and searches run from the US) and duplicate websites (keeping the one with more reviews). Keeps every other business,
 * in the order Google returned them. Every skip has a reason.
 */
export function filterBusinesses(businesses: Business[]): {
  kept: Business[];
  skipped: Skipped[];
} {
  const skipped: Skipped[] = [];
  const country = mainCountry(businesses);
  const otherCountry = (b: Business) => b.country !== null && country !== null && b.country !== country;

  // For each website domain, the business with the most reviews. The first one wins a tie.
  const bestForDomain = new Map<string, Business>();
  for (const b of businesses) {
    const domain = ownDomain(b.website);
    if (!domain || b.closed || otherCountry(b)) continue;
    const best = bestForDomain.get(domain);
    if (!best || b.reviewCount > best.reviewCount) bestForDomain.set(domain, b);
  }

  const kept: Business[] = [];
  for (const b of businesses) {
    const domain = ownDomain(b.website);
    if (b.closed) skipped.push({ name: b.name, reason: "closed" });
    else if (otherCountry(b)) skipped.push({ name: b.name, reason: "other_country" });
    else if (domain && bestForDomain.get(domain) !== b) skipped.push({ name: b.name, reason: "same_website" });
    else kept.push(b);
  }
  return { kept, skipped };
}

/** True when `isoDate` falls within the last `months` months before `now`. Missing or broken dates do not count. */
export function isRecent(isoDate: string | null, now: Date, months: number): boolean {
  if (!isoDate) return false;
  const posted = new Date(isoDate);
  if (Number.isNaN(posted.getTime())) return false;
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  return posted >= cutoff && posted <= now;
}

/** Reviews older than this never count: the longest period a results page offers is 2 years. */
export const MAX_PERIOD_MONTHS = 24;

/** True for a bad review: 1 or 2 stars. */
export const isBad = (r: Review) => r.rating !== null && r.rating <= 2;

/**
 * Keeps every review from the last 2 years, newest first, for the period stats (spec section 4).
 * Only bad reviews keep their text and the owner's reply, each cut to `reviewChars`: good and neutral ones are only
 * counted, so their text and reply are dropped.
 */
export function prepareReviews(reviews: Review[], now: Date, settings: Pick<Settings, "reviewChars">): Review[] {
  const cut = (s: string) => (s.length > settings.reviewChars ? s.slice(0, settings.reviewChars) : s);
  return reviews
    .filter((r) => r.rating !== null && isRecent(r.isoDate, now, MAX_PERIOD_MONTHS))
    .sort((a, b) => Date.parse(b.isoDate ?? "") - Date.parse(a.isoDate ?? ""))
    .map((r) => {
      if (isBad(r))
        return {
          ...r,
          text: cut(r.text),
          textEnglish: r.textEnglish === null ? null : cut(r.textEnglish),
          ...(r.ownerReply ? { ownerReply: cut(r.ownerReply) } : {}),
        };
      const { ownerReply: _reply, ownerReplyWhen: _when, ...rest } = r;
      void _reply;
      void _when;
      return { ...rest, text: "", textEnglish: null };
    });
}

/**
 * The bad reviews with text from the last `months` months, newest first.
 * Kept for the share view and older tests. The results pages use lib/stats.ts.
 */
export function keepBadReviews(reviews: Review[], now: Date, settings: Pick<Settings, "recentMonths" | "reviewChars">): Review[] {
  return prepareReviews(reviews, now, settings).filter((r) => isBad(r) && r.text.trim() !== "" && isRecent(r.isoDate, now, settings.recentMonths));
}
