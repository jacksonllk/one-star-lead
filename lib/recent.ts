/**
 * Each visitor's last 10 searches, newest first, kept in their own cookie. One visitor never sees another's searches,
 * and nothing about them is stored on the server. A search's results expire after a day, and its page then offers to
 * run it again.
 */
export type RecentSearch = {
  business: string;
  city: string;
  createdAt: string;
};

export const RECENT_COOKIE = "osl_recent";
export const RECENT_MAX_AGE = 30 * 24 * 60 * 60;
const MAX = 10;
/** The search boxes take 80 characters, so 10 searches stay well under a cookie's 4 KB. */
const MAX_FIELD = 80;

const same = (a: RecentSearch, b: RecentSearch) =>
  a.business.trim().toLowerCase() === b.business.trim().toLowerCase() &&
  a.city.trim().toLowerCase() === b.city.trim().toLowerCase();

const isSearch = (v: unknown): v is RecentSearch =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as RecentSearch).business === "string" &&
  typeof (v as RecentSearch).city === "string" &&
  typeof (v as RecentSearch).createdAt === "string";

/** The list in a cookie value. A missing, damaged or edited cookie gives an empty or shorter list, never an error. */
export function parseRecent(value: string | undefined): RecentSearch[] {
  if (!value) return [];
  try {
    const list: unknown = JSON.parse(value);
    if (!Array.isArray(list)) return [];
    return list
      .filter(isSearch)
      .map((s) => ({
        business: s.business.slice(0, MAX_FIELD),
        city: s.city.slice(0, MAX_FIELD),
        createdAt: s.createdAt.slice(0, 40),
      }))
      .slice(0, MAX);
  } catch {
    return [];
  }
}

/** Puts a search at the top. A repeat of the same words moves up instead of appearing twice. */
export function addRecent(
  list: RecentSearch[],
  search: RecentSearch,
): RecentSearch[] {
  const clean = {
    business: search.business.slice(0, MAX_FIELD),
    city: search.city.slice(0, MAX_FIELD),
    createdAt: search.createdAt,
  };
  return [clean, ...list.filter((s) => !same(s, clean))].slice(0, MAX);
}

export function formatRecent(list: RecentSearch[]): string {
  return JSON.stringify(list.slice(0, MAX));
}
