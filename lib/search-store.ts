/**
 * Saving and loading searches, shared by the server actions (app/actions.ts) and the route that reads one business
 * (app/api/pull/route.ts). Everything is filed under its owner (lib/owner.ts). The search, each business and the
 * sidebar list are saved under their own keys, so two businesses that finish at once never overwrite each other.
 * How long things are kept: until deleted on a self-hosted copy, 30 days after the search ran with sign-in, a day on a
 * public demo (keepFor in lib/owner.ts).
 */
import { usesKeywords } from "./classifier";
import { cookies } from "next/headers";
import { createScrapeApi, type ScrapeApi } from "./context";
import { createMcpScrapeApi } from "./context-mcp";
import {
  cookieOptions,
  freshSession,
  seal,
  secret,
  SESSION_COOKIE,
  SESSION_SECONDS,
  signInOn,
  unseal,
  type Session,
} from "./context-sign-in";
import { labelByKeywords } from "./keywords";
import { businessTypeById } from "./themes";
import { keepFor, SHARE_READS_SECONDS } from "./owner";
import { nextToRead, wantedIndexes, type ReviewRange } from "./range";
import { dueForRemoval, expired, parseEntries, type SearchEntry } from "./recent";
import { createSampleApi, sampleDataOn } from "./sample-data";
import {
  businessKeys,
  isCurrentSearch,
  isSavedLead,
  leadKey,
  aliasKey,
  sameResults,
  searchKey,
  searchKeys,
  type KeptBusiness,
  type LeadResult,
  type SavedLead,
  type SavedSearch,
  type SearchResult,
} from "./search";
import { handledIndexes } from "./stats";
import type { Store } from "./store/types";

/**
 * The API this request calls: made-up sample data, the signed-in visitor's context.dev account (CONTEXT_SIGN_IN=true),
 * or the server's own key. Null with the message to show when none applies; `signIn` asks the page to offer sign-in.
 * In sign-in mode the server's key is never used for a visitor's search. Refreshing an expired token rewrites the
 * cookie, so call it only where cookies can be written: a server action or a route.
 */
export async function chooseScrapeApi(): Promise<
  | { api: ScrapeApi; error: null; signIn?: undefined }
  | { api: null; error: string; signIn?: boolean }
> {
  if (sampleDataOn())
    return { api: createSampleApi({ realisticWait: true }), error: null };
  if (signInOn()) {
    const jar = await cookies();
    const key = secret();
    const session = unseal<Session>(jar.get(SESSION_COOKIE)?.value, key);
    if (!session)
      return { api: null, error: "Sign in with context.dev to search.", signIn: true };
    const fresh = await freshSession(session);
    if (!fresh) {
      jar.delete(SESSION_COOKIE);
      return { api: null, error: "Your context.dev sign-in ended. Sign in again to search.", signIn: true };
    }
    if (fresh.changed)
      jar.set(SESSION_COOKIE, seal(fresh.session, key), cookieOptions(process.env.NODE_ENV === "production", SESSION_SECONDS));
    return { api: createMcpScrapeApi(fresh.session.access), error: null };
  }
  if (process.env.CONTEXT_DEV_API_KEY)
    return {
      api: createScrapeApi(process.env.CONTEXT_DEV_API_KEY),
      error: null,
    };
  return {
    api: null,
    error:
      "Add your context.dev key to .env as CONTEXT_DEV_API_KEY, or set SAMPLE_DATA=true to try made-up data.",
  };
}

/** The first value found under these keys, in order. */
async function firstOf(store: Store, keys: string[]): Promise<unknown> {
  for (const key of keys) {
    const value = await store.get<unknown>(key);
    if (value !== null) return value;
  }
  return null;
}

/** Saves a search for its owner. */
export function saveSearch(
  store: Store,
  owner: string,
  search: SavedSearch,
): Promise<void> {
  return store.set(
    searchKey(owner, search.business, search.city),
    search,
    keepFor(search.createdAt),
  );
}

/**
 * The saved search for these words, or for another wording that found the same businesses. Null when it has not run,
 * has expired, or was saved by an older version.
 */
export async function loadSavedSearch(
  store: Store,
  owner: string,
  business: string,
  city: string,
): Promise<SavedSearch | null> {
  const saved = await firstOf(store, searchKeys(owner, business, city));
  if (isCurrentSearch(saved)) return saved;
  const alias = await store.get<unknown>(aliasKey(owner, business, city));
  if (!isWording(alias)) return null;
  // One step only: an alias always points to a search saved under its own words.
  const target = await firstOf(
    store,
    searchKeys(owner, alias.business, alias.city),
  );
  return isCurrentSearch(target) ? target : null;
}

type Wording = { business: string; city: string };
const isWording = (v: unknown): v is Wording =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as Wording).business === "string" &&
  typeof (v as Wording).city === "string";

/**
 * The owner's saved search that found mostly the same businesses as a new one (sameResults in lib/search.ts), or null.
 * Only searches in the sidebar count, so a deleted search is never brought back this way.
 */
export async function findSameResults(
  store: Store,
  owner: string,
  search: SavedSearch,
  entries: SearchEntry[],
): Promise<SavedSearch | null> {
  for (const entry of entries) {
    if (entry.deletedAt) continue;
    const saved = await loadSavedSearch(
      store,
      owner,
      entry.business,
      entry.city,
    );
    if (saved && saved.id !== search.id && sameResults(saved, search))
      return saved;
  }
  return null;
}

/** Points another wording at a saved search, so searching it again opens that search at no cost. */
export function saveAlias(
  store: Store,
  owner: string,
  wording: Wording,
  target: SavedSearch,
): Promise<void> {
  return store.set(
    aliasKey(owner, wording.business, wording.city),
    { business: target.business, city: target.city },
    keepFor(target.createdAt),
  );
}

/** True when a search with these words is saved but in an older format, so it cannot be shown. */
export async function isOutdatedSearch(
  store: Store,
  owner: string,
  business: string,
  city: string,
): Promise<boolean> {
  const saved = await firstOf(store, searchKeys(owner, business, city));
  return saved !== null && !isCurrentSearch(saved);
}

/**
 * One business of a search as saved: this run's own copy first, then the owner's copy from another search of the
 * last 7 days (skipped after Refresh, which reads everything again). Null when it has not been read yet.
 */
export async function loadLead(
  store: Store,
  owner: string,
  search: SavedSearch,
  kept: KeptBusiness,
): Promise<SavedLead | null> {
  const own = await store.get<unknown>(leadKey(search.id, kept.index));
  if (isSavedLead(own))
    return "lead" in own
      ? { lead: { ...own.lead, index: kept.index, business: kept.business } }
      : own;
  if (search.fresh) return null;
  const shared = await firstOf(
    store,
    businessKeys(owner, search.typeId, kept.business.placeId),
  );
  if (isSavedLead(shared) && "lead" in shared)
    return {
      lead: { ...shared.lead, index: kept.index, business: kept.business },
    };
  return null;
}

/**
 * The saved search with every business read so far, the same way loadLead finds one. A business not asked for yet
 * still shows when another search of the owner's read it, because that costs nothing. Two batch reads cover a search
 * of any size: this run's own copies, then the owner's copies for the rest.
 */
export async function loadSearchResult(
  store: Store,
  owner: string,
  business: string,
  city: string,
): Promise<SearchResult | null> {
  const search = await loadSavedSearch(store, owner, business, city);
  if (!search) return null;
  const own = await store.getMany<unknown>(
    search.kept.map((k) => leadKey(search.id, k.index)),
  );
  const leads: LeadResult[] = [];
  const failed: number[] = [];
  const missing: KeptBusiness[] = [];
  search.kept.forEach((k, i) => {
    const value = own[i];
    if (!isSavedLead(value)) missing.push(k);
    else if ("lead" in value)
      leads.push({ ...value.lead, index: k.index, business: k.business });
    else failed.push(k.index);
  });
  if (!search.fresh && missing.length > 0) {
    const copies = await store.getMany<unknown>(
      missing.map(
        (k) => businessKeys(owner, search.typeId, k.business.placeId)[0],
      ),
    );
    missing.forEach((k, i) => {
      const value = copies[i];
      if (isSavedLead(value) && "lead" in value)
        leads.push({ ...value.lead, index: k.index, business: k.business });
    });
  }
  leads.sort((a, b) => a.index - b.index);
  // Keyword labels cost nothing to work out again, so saved businesses always use the current themes.json: a better
  // keyword list applies to every saved search without checking any business again. Model labels stay as saved.
  if (usesKeywords()) {
    const type = businessTypeById(search.typeId);
    for (const lead of leads) {
      const { labels, evidence } = labelByKeywords(
        lead.badReviews.filter((r) => r.text.trim() !== ""),
        type,
      );
      lead.labels = labels;
      lead.evidence = evidence;
    }
  }
  return { ...search, leads, failed };
}

/**
 * "Read the next": adds the next `count` businesses inside `range`, in Google's order, to the ones the search reads.
 * Returns their indexes, which are empty when none are left. Null when the search is gone, ran again, or was saved
 * before searches kept their whole list.
 */
export async function askToRead(
  store: Store,
  owner: string,
  target: { business: string; city: string; searchId: string },
  range: ReviewRange,
  count: number,
): Promise<number[] | null> {
  const search = await loadSavedSearch(
    store,
    owner,
    target.business,
    target.city,
  );
  if (!search || search.id !== target.searchId || !search.wanted) return null;
  const result = await loadSearchResult(
    store,
    owner,
    target.business,
    target.city,
  );
  if (!result) return null;
  const next = nextToRead(search.kept, handledIndexes(result), range, count);
  if (next.length > 0)
    await saveSearch(store, owner, {
      ...search,
      wanted: [...search.wanted, ...next],
    });
  return next;
}

/**
 * Saves one business's read with its search, kept as long as the search. A successful read is also saved as the
 * owner's copy for 7 days (less when the search expires sooner), so their other searches that find the business
 * reuse it.
 */
export async function saveLead(
  store: Store,
  owner: string,
  search: SavedSearch,
  kept: KeptBusiness,
  saved: SavedLead,
): Promise<void> {
  await store.set(leadKey(search.id, kept.index), saved, keepFor(search.createdAt));
  if ("lead" in saved) {
    const ttlSeconds = Math.min(
      SHARE_READS_SECONDS,
      keepFor(search.createdAt).ttlSeconds ?? SHARE_READS_SECONDS,
    );
    await store.set(
      businessKeys(owner, search.typeId, kept.business.placeId)[0],
      saved,
      { ttlSeconds },
    );
  }
}

/** Where an owner's sidebar list is saved. */
const listKey = (owner: string) => `searches:${owner}`;

export async function loadEntries(
  store: Store,
  owner: string,
): Promise<SearchEntry[]> {
  return parseEntries(await store.get<unknown>(listKey(owner)));
}

/**
 * Saves an owner's sidebar list after a change. Searches deleted more than a minute ago are removed for good here,
 * with their businesses, so Undo works for a minute and nothing deleted stays in the database after that.
 */
export async function saveEntries(
  store: Store,
  owner: string,
  list: SearchEntry[],
  now = new Date(),
): Promise<void> {
  const { keep, remove } = dueForRemoval(list, now);
  // Entries whose search has expired leave the list too. The store already deleted their data.
  await store.set(listKey(owner), keep.filter((e) => !expired(e, now)), keepFor());
  for (const entry of remove) await removeSearch(store, owner, entry);
}

/** Removes a search and its own copies of its businesses. The owner's 7-day copies expire on their own. */
async function removeSearch(
  store: Store,
  owner: string,
  entry: SearchEntry,
): Promise<void> {
  const search = await loadSavedSearch(
    store,
    owner,
    entry.business,
    entry.city,
  );
  // Only businesses asked for have a copy of this run's own.
  if (search)
    for (const index of wantedIndexes(search))
      await store.delete(leadKey(search.id, index));
  for (const key of searchKeys(owner, entry.business, entry.city))
    await store.delete(key);
}
