"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { chooseClassifier } from "@/lib/classifier";
import { createScrapeApi } from "@/lib/context";
import { resultsPath } from "@/lib/links";
import { createSampleApi, sampleDataOn } from "@/lib/sample-data";
import { runSearch, searchKey } from "@/lib/search";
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

/** Saved searches last a day, so a repeat visit shows the same list without new API calls. */
const SEARCH_TTL_SECONDS = 24 * 60 * 60;

const MAX_INPUT = 80;

/** Runs a search from the search form, saves it, then opens its results page. */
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

  let api;
  if (sampleDataOn()) api = createSampleApi();
  else if (process.env.CONTEXT_DEV_API_KEY)
    api = createScrapeApi(process.env.CONTEXT_DEV_API_KEY);
  else
    return {
      error:
        "Add your context.dev key to .env as CONTEXT_DEV_API_KEY, or set SAMPLE_DATA=true to try made-up data.",
    };

  try {
    const result = await runSearch({
      api,
      business,
      city,
      settings: loadSettings(),
      classify: chooseClassifier().classify,
    });
    await store.store.set(searchKey(business, city), result, {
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
