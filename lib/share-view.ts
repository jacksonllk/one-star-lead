/**
 * The share view (spec section 7). Masking happens on the server, into a type that has no field for a name,
 * contact, star rating, review count or review text. A share-view page cannot show what it never receives.
 */
import type { ThemeCount } from "./pitch";
import type { Lead } from "./rank";

export type ShareLead = {
  /** "Plumber 3": the searched word plus the rank. */
  label: string;
  rank: number;
  badReviews: number;
  enough: boolean;
  ownerReplied: number;
  themes: ThemeCount[];
};

/** "plumbers" → "Plumber", "auto repair shops" → "Auto repair shop". */
export function businessWord(searched: string): string {
  const t = searched.trim().replace(/\s+/g, " ").toLowerCase();
  const singular = /[^s]s$/.test(t) ? t.slice(0, -1) : t;
  return singular.charAt(0).toUpperCase() + singular.slice(1);
}

export function maskLead(lead: Lead, rank: number, searched: string, themes: ThemeCount[]): ShareLead {
  return {
    label: `${businessWord(searched)} ${rank}`,
    rank,
    badReviews: lead.badReviews.length,
    enough: lead.enough,
    ownerReplied: lead.ownerReplied,
    themes: themes.map(({ id, name, short, count, pitch }) => ({ id, name, short, count, pitch })),
  };
}

/** What a share-view page must never contain (acceptance test 4). */
export type Secrets = {
  names: string[];
  phones: string[];
  emails: string[];
  ratings: number[];
  reviewCounts: number[];
  reviewTexts: string[];
};

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];

/** Every leak of a secret in the page text. An empty list passes test 4. Runs of 6 or more review words count as a leak. */
export function findLeaks(pageText: string, secrets: Secrets, runLength = 6): string[] {
  const leaks: string[] = [];
  const lower = pageText.toLowerCase();
  const digits = pageText.replace(/\D/g, "");
  const pageWords = ` ${words(pageText).join(" ")} `;
  const hasNumber = (n: number) => new RegExp(`(^|[^\\d.,])${String(n).replace(".", "\\.")}(?![\\d]|\\.\\d)`).test(pageText);

  for (const name of secrets.names) if (name && lower.includes(name.toLowerCase())) leaks.push(`name: ${name}`);
  for (const email of secrets.emails) if (email && lower.includes(email.toLowerCase())) leaks.push(`email: ${email}`);
  for (const phone of secrets.phones) {
    const d = phone.replace(/\D/g, "");
    // The last 7 digits catch the number with or without a country or area code.
    if (d.length >= 7 && digits.includes(d.slice(-7))) leaks.push(`phone: ${phone}`);
  }
  for (const rating of secrets.ratings) if (hasNumber(rating)) leaks.push(`rating: ${rating}`);
  for (const count of secrets.reviewCounts) {
    if (hasNumber(count) || pageText.includes(count.toLocaleString("en-US"))) leaks.push(`review count: ${count}`);
  }
  for (const text of secrets.reviewTexts) {
    const w = words(text);
    for (let i = 0; i + runLength <= w.length; i++) {
      const run = w.slice(i, i + runLength).join(" ");
      if (pageWords.includes(` ${run} `)) {
        leaks.push(`review words: ${run}`);
        break;
      }
    }
  }
  return leaks;
}
