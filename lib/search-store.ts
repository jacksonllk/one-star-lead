/**
 * Saving and loading searches, shared by the search form's action and the route that reads one business
 * (app/api/pull/route.ts). The search and each business are saved under their own keys, so two businesses
 * that finish at once never overwrite each other.
 */
import { createScrapeApi, type ScrapeApi } from "./context";
import { createSampleApi, sampleDataOn } from "./sample-data";
import { isCurrentSearch, isSavedLead, leadKey, searchKey, type LeadResult, type SavedLead, type SavedSearch, type SearchResult } from "./search";
import type { Store } from "./store/types";

/** Saved searches last a day, so a repeat visit shows the same list without new API calls. */
export const SEARCH_TTL_SECONDS = 24 * 60 * 60;

/** The API this copy calls: made-up sample data, or the server's own key. Null with the message to show when neither is set. */
export function chooseScrapeApi(): { api: ScrapeApi; error: null } | { api: null; error: string } {
  if (sampleDataOn()) return { api: createSampleApi(), error: null };
  if (process.env.CONTEXT_DEV_API_KEY) return { api: createScrapeApi(process.env.CONTEXT_DEV_API_KEY), error: null };
  return {
    api: null,
    error: "Add your context.dev key to .env as CONTEXT_DEV_API_KEY, or set SAMPLE_DATA=true to try made-up data.",
  };
}

/** The saved search for these words, or null when it has not run, has expired, or was saved by an older version. */
export async function loadSavedSearch(store: Store, business: string, city: string): Promise<SavedSearch | null> {
  const saved = await store.get<unknown>(searchKey(business, city));
  return isCurrentSearch(saved) ? saved : null;
}

/** The saved search with every business read so far. */
export async function loadSearchResult(store: Store, business: string, city: string): Promise<SearchResult | null> {
  const search = await loadSavedSearch(store, business, city);
  if (!search) return null;
  const saved = await Promise.all(search.kept.map((k) => store.get<unknown>(leadKey(search.id, k.index))));
  const leads: LeadResult[] = [];
  const failed: number[] = [];
  saved.forEach((value, i) => {
    if (!isSavedLead(value)) return;
    if ("lead" in value) leads.push(value.lead);
    else failed.push(search.kept[i].index);
  });
  return { ...search, leads, failed };
}

export function saveLead(store: Store, searchId: string, index: number, saved: SavedLead): Promise<void> {
  return store.set(leadKey(searchId, index), saved, { ttlSeconds: SEARCH_TTL_SECONDS });
}
