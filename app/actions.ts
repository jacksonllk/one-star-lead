"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resultsPath } from "@/lib/links";
import { findBusinesses, searchKey } from "@/lib/search";
import { chooseScrapeApi, SEARCH_TTL_SECONDS } from "@/lib/search-store";
import {
  addRecent,
  formatRecent,
  parseRecent,
  RECENT_COOKIE,
  RECENT_MAX_AGE,
} from "@/lib/recent";
import { loadSettings } from "@/lib/settings";
import { getStore } from "@/lib/store";

export type SearchState = { error: string | null };

const MAX_INPUT = 80;

/**
 * The search form's first step: finds the businesses, saves the search, then opens its results page. The page then
 * reads each business's reviews through app/api/pull, so this request waits on one context.dev call only.
 */
export async function search(
  _state: SearchState,
  form: FormData,
): Promise<SearchState> {
  const business = String(form.get("business") ?? "").trim();
  const city = String(form.get("city") ?? "").trim();
  if (!business || !city)
    return { error: "Type a kind of business and a city." };
  if (business.length > MAX_INPUT || city.length > MAX_INPUT)
    return { error: "Keep each box under 80 characters." };

  const store = getStore();
  if (!store.store)
    return {
      error:
        "This copy has no database yet. Follow the setup steps in the README.",
    };

  const { api, error } = chooseScrapeApi();
  if (!api) return { error };

  try {
    const search = await findBusinesses({
      api,
      business,
      city,
      settings: loadSettings(),
    });
    await store.store.set(searchKey(business, city), search, {
      ttlSeconds: SEARCH_TTL_SECONDS,
    });
  } catch (error) {
    // The cause goes to the server log for the developer. The screen names only what failed.
    console.error("[one-star-lead] search failed", error);
    return { error: "Search failed. Try again in a minute." };
  }
  // The visitor's own recent searches, in their cookie: never shared with other visitors.
  const jar = await cookies();
  const recent = addRecent(parseRecent(jar.get(RECENT_COOKIE)?.value), {
    business,
    city,
    createdAt: new Date().toISOString(),
  });
  jar.set(RECENT_COOKIE, formatRecent(recent), {
    path: "/",
    maxAge: RECENT_MAX_AGE,
    sameSite: "lax",
    httpOnly: true,
  });
  redirect(resultsPath(business, city));
}
