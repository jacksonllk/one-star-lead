"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { resultsPath } from "@/lib/links";
import { currentOwner, expiresAt, ownerForWrite } from "@/lib/owner";
import {
  addEntry,
  deleteEntry,
  pinEntry,
  renameEntry,
  restoreEntry,
} from "@/lib/recent";
import { resolvePlace, type Place } from "@/lib/places";
import type { ReviewRange } from "@/lib/range";
import { signInOn } from "@/lib/context-sign-in";
import { findBusinesses } from "@/lib/search";
import {
  askToRead,
  chooseScrapeApi,
  findSameResults,
  loadEntries,
  loadSavedSearch,
  saveAlias,
  saveEntries,
  saveSearch,
} from "@/lib/search-store";
import { loadSettings } from "@/lib/settings";
import { getStore } from "@/lib/store";

export type SearchState = {
  error: string | null;
  /**
   * Sign-in mode: the address that starts the context.dev sign-in, set when the visitor is not signed in or their
   * sign-in ended. The page goes there at once, and the sign-in returns to `returnTo`.
   */
  signIn?: string;
  /** When the city names several places: the biggest few, for the form to offer as one-click choices. */
  choices?: Place[];
};

const MAX_INPUT = 80;

const signInHref = (returnTo: string) => `/api/auth/start?returnTo=${encodeURIComponent(returnTo)}`;

/** The home page with the search filled in, so a visitor who signs in to search finds their words waiting. */
const homeWith = (business: string, city: string) =>
  `/?${new URLSearchParams({ business, city }).toString()}`;

/**
 * The search form's first step: finds the businesses, saves the search, then opens its results page. The page then
 * reads each business's reviews through app/api/pull, so this request waits on one context.dev call only.
 */
export async function search(
  _state: SearchState,
  form: FormData,
): Promise<SearchState> {
  const business = String(form.get("business") ?? "").trim();
  const typedCity = String(form.get("city") ?? "").trim();
  if (!business || !typedCity)
    return { error: "Type a kind of business and a city." };
  if (business.length > MAX_INPUT || typedCity.length > MAX_INPUT)
    return { error: "Keep each box under 80 characters." };

  // The city becomes the one name of the place it means ("austin texas" -> "Austin, TX"), so every wording of a place
  // finds the same saved search. A name shared by several big places is asked about before any paid call.
  const place = await resolvePlace(typedCity);
  if (place.kind === "several")
    return {
      error: `Which ${place.name} do you mean?`,
      choices: place.places,
    };
  const city = place.kind === "place" ? place.place.label : typedCity;

  const store = getStore().store;
  if (!store)
    return {
      error:
        "This copy has no database yet. Follow the setup steps in the README.",
    };
  // Sign-in mode: nothing is searched or saved until the visitor signs in with context.dev.
  if (signInOn() && !(await currentOwner()))
    return { error: null, signIn: signInHref(homeWith(business, typedCity)) };
  const owner = await ownerForWrite();

  // The same search, in any wording, opens as saved: no new API call. Its unread businesses carry on reading.
  let words = await loadSavedSearch(store, owner, business, city);
  // Set when a new wording found mostly the businesses of a saved search, which then opens instead.
  let sameAs: string | null = null;
  if (!words) {
    const { api, error, signIn } = await chooseScrapeApi();
    if (!api)
      return signIn
        ? { error: null, signIn: signInHref(homeWith(business, typedCity)) }
        : { error };
    try {
      const found = await findBusinesses({
        api,
        business,
        city,
        settings: loadSettings(),
      });
      // The business list cost 1 credit. Reading the businesses again would cost 1 each, so a match opens the saved
      // search, and this wording points to it from now on.
      const match = await findSameResults(
        store,
        owner,
        found,
        await loadEntries(store, owner),
      );
      if (match) {
        await saveAlias(store, owner, found, match);
        sameAs = `${found.business} in ${found.city}`;
        words = match;
      } else {
        await saveSearch(store, owner, found);
        words = found;
      }
    } catch (error) {
      // The cause goes to the server log for the developer. The screen names only what failed.
      console.error("[one-star-lead] search failed", error);
      return { error: "Search failed. Try again in a minute." };
    }
  }
  await saveEntries(
    store,
    owner,
    addEntry(await loadEntries(store, owner), {
      business: words.business,
      city: words.city,
      createdAt: new Date().toISOString(),
      // From when the search ran, not now: a saved search opened again keeps its first run's expiry.
      expiresAt: expiresAt(words.createdAt),
    }),
  );
  // Reload the sidebar too: it sits in the layout, which a redirect alone does not reload.
  refresh();
  const path = resultsPath(words.business, words.city);
  redirect(sameAs ? `${path}?same=${encodeURIComponent(sameAs)}` : path);
}

/**
 * Reads a search's businesses again: a new business list (1 credit) and every business read afresh, never taken from
 * another search's copy. The name and pin stay.
 */
export async function refreshSearch(
  business: string,
  city: string,
): Promise<SearchState> {
  const store = getStore().store;
  const owner = await currentOwner();
  if (!store || !owner) return { error: "Refresh failed. Try again." };
  const { api, error, signIn } = await chooseScrapeApi();
  if (!api)
    return signIn
      ? { error: null, signIn: signInHref(resultsPath(business, city)) }
      : { error };
  try {
    const search = await findBusinesses({
      api,
      business,
      city,
      settings: loadSettings(),
    });
    await saveSearch(store, owner, { ...search, fresh: true });
    await saveEntries(
      store,
      owner,
      addEntry(await loadEntries(store, owner), {
        business: search.business,
        city: search.city,
        createdAt: search.createdAt,
        expiresAt: expiresAt(search.createdAt),
      }),
    );
    refresh();
    return { error: null };
  } catch (error) {
    console.error("[one-star-lead] refresh failed", error);
    return { error: "Refresh failed. Try again in a minute." };
  }
}

/**
 * "Read the next" on the results page: adds the next batch inside the user's review range to the businesses the search
 * reads. The page then reads them through app/api/pull, like the first batch. This action calls no API.
 */
export async function readNext(
  target: { business: string; city: string; searchId: string },
  range: ReviewRange,
): Promise<{ indexes: number[] } | { error: string }> {
  const store = getStore().store;
  const owner = await currentOwner();
  const valid =
    Number.isInteger(range.min) &&
    range.min >= 0 &&
    (range.max === null || (Number.isInteger(range.max) && range.max >= range.min));
  if (!store || !owner || !valid) return { error: "Reading more failed. Try again." };
  const indexes = await askToRead(
    store,
    owner,
    target,
    range,
    loadSettings().readBatch,
  );
  return indexes === null
    ? { error: "This search changed. Reload the page." }
    : { indexes };
}

type Target = { business: string; city: string };

/** Changes the owner's sidebar list. Each change is one small server action. */
async function changeList(
  edit: (
    list: Awaited<ReturnType<typeof loadEntries>>,
  ) => Awaited<ReturnType<typeof loadEntries>>,
): Promise<void> {
  const store = getStore().store;
  const owner = await currentOwner();
  if (!store || !owner) return;
  await saveEntries(store, owner, edit(await loadEntries(store, owner)));
  refresh();
}

export async function renameSearch(target: Target, title: string) {
  await changeList((list) => renameEntry(list, target, title));
}

export async function pinSearch(target: Target, pinned: boolean) {
  await changeList((list) => pinEntry(list, target, pinned));
}

/** Hides the search at once. Its data is removed a minute later, so Undo (restoreSearch) can bring it back. */
export async function deleteSearch(target: Target) {
  await changeList((list) => deleteEntry(list, target, new Date()));
}

export async function restoreSearch(target: Target) {
  await changeList((list) => restoreEntry(list, target));
}
