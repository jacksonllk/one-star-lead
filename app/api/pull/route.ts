/**
 * Reads one business of a saved search: its newest reviews, sorted into themes. The results page calls this for each
 * business, 2 at a time, so no request waits on more than one context.dev call. Server actions would run one at a time
 * in the browser, so this is a route.
 * A business already read is returned from the store, so a reload or a second tab never pays for it twice.
 */
import { chooseClassifier } from "@/lib/classifier";
import { SignInExpired } from "@/lib/context-mcp";
import { sameOrigin, signInOn } from "@/lib/context-sign-in";
import { RetryLater } from "@/lib/queue";
import { wantedIndexes } from "@/lib/range";
import {
  businessKeys,
  pullLead,
  type KeptBusiness,
  type LeadResult,
  type SavedSearch,
} from "@/lib/search";
import {
  chooseScrapeApi,
  loadLead,
  loadSavedSearch,
  saveLead,
} from "@/lib/search-store";
import { loadSettings } from "@/lib/settings";
import { currentOwner } from "@/lib/owner";
import { getStore } from "@/lib/store";
import type { Store } from "@/lib/store/types";

/** What the page gets back for one business. `gone`: the search expired or ran again, so the page reloads it. */
export type PullAnswer =
  | { lead: LeadResult }
  | { failed: true }
  | { retryAfter: number }
  | { gone: true };

const answer = (body: PullAnswer, status = 200) =>
  Response.json(body, { status });

/** Reads in progress on this server, so two requests for the same business share one context.dev call. */
const inFlight = new Map<string, Promise<PullAnswer>>();

/**
 * Marks a business as being read, in the store, so a reload, a second tab or another server copy waits for that read
 * instead of paying for it again. It expires on its own if a server stops mid-read. A call stops at 90 s (lib/context.ts).
 */
const READING_TTL_SECONDS = 120;
/** How long a request for a business that is being read elsewhere waits before asking again. */
const WAIT_SECONDS = 4;

export async function POST(request: Request) {
  // In sign-in mode a read spends the visitor's credits, so only this site's own pages may ask for one.
  if (signInOn() && !sameOrigin(request))
    return Response.json({ error: "Not allowed." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as {
    business?: unknown;
    city?: unknown;
    searchId?: unknown;
    index?: unknown;
  } | null;
  const { business, city, searchId, index } = body ?? {};
  if (
    typeof business !== "string" ||
    typeof city !== "string" ||
    typeof searchId !== "string" ||
    typeof index !== "number"
  ) {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }

  const store = getStore().store;
  if (!store) return answer({ gone: true });
  const owner = await currentOwner();
  if (!owner) return answer({ gone: true });
  const search = await loadSavedSearch(store, owner, business, city);
  const kept = search?.kept.find((k) => k.index === index);
  if (!search || search.id !== searchId || !kept) return answer({ gone: true });
  // Only a business the user asked to read is read, so no request can spend credits outside the batches they chose.
  if (!wantedIndexes(search).includes(index))
    return Response.json({ error: "Not asked for." }, { status: 403 });

  const already = await loadLead(store, owner, search, kept);
  if (already) return answer(already);
  // Keyed by place ID, so two searches that found the same business share one read.
  const key = businessKeys(owner, search.typeId, kept.business.placeId)[0];

  // Claim the business on this server in the same step as the check, with no wait between, so requests that arrive
  // together share one read.
  let read = inFlight.get(key);
  if (!read) {
    read = claimAndRead(store, owner, search, kept, key).finally(() =>
      inFlight.delete(key),
    );
    inFlight.set(key, read);
  }
  const result = await read;
  // A read shared with another search has that search's position for the business. Use this one's.
  return answer(
    "lead" in result
      ? { lead: { ...result.lead, index: kept.index, business: kept.business } }
      : result,
  );
}

/**
 * Reads a business unless another server copy is reading it, which the store's mark shows. Then the page waits and
 * asks again. The saved copy is checked once more after marking, in case a read finished in between.
 */
async function claimAndRead(
  store: Store,
  owner: string,
  search: SavedSearch,
  kept: KeptBusiness,
  key: string,
): Promise<PullAnswer> {
  const readingKey = `reading:${key}`;
  const claimed = await store.setIfAbsent(readingKey, true, {
    ttlSeconds: READING_TTL_SECONDS,
  });
  if (!claimed) return { retryAfter: WAIT_SECONDS };
  try {
    const justSaved = await loadLead(store, owner, search, kept);
    if (justSaved) return justSaved;
    return await readBusiness(store, owner, search, kept);
  } finally {
    await store.delete(readingKey);
  }
}

async function readBusiness(
  store: Store,
  owner: string,
  search: SavedSearch,
  kept: KeptBusiness,
): Promise<PullAnswer> {
  const { api, error } = await chooseScrapeApi();
  if (!api) {
    console.error(`[one-star-lead] reading a business failed: ${error}`);
    return { failed: true };
  }
  try {
    const lead = await pullLead({
      api,
      search,
      kept,
      settings: loadSettings(),
      classify: chooseClassifier().classify,
    });
    await saveLead(store, owner, search, kept, { lead });
    return { lead };
  } catch (error) {
    if (error instanceof RetryLater) return { retryAfter: error.seconds };
    // An ended sign-in is not this business's fault: report it unread, and save nothing, so it reads after signing in again.
    if (error instanceof SignInExpired) return { failed: true };
    // The cause goes to the server log for the developer. The page shows only that this business could not be read.
    console.error(
      `[one-star-lead] reading business ${kept.index} of "${search.business} in ${search.city}" failed`,
      error,
    );
    await saveLead(store, owner, search, kept, { failed: true });
    return { failed: true };
  }
}
