/**
 * Reads one business of a saved search: its newest reviews, sorted into themes. The results page calls this for each
 * business, 2 at a time, so no request waits on more than one context.dev call. Server actions would run one at a time
 * in the browser, so this is a route.
 * A business already read is returned from the store, so a reload or a second tab never pays for it twice.
 */
import { chooseClassifier } from "@/lib/classifier";
import { RetryLater } from "@/lib/queue";
import {
  isSavedLead,
  leadKey,
  pullLead,
  type KeptBusiness,
  type LeadResult,
  type SavedSearch,
} from "@/lib/search";
import { chooseScrapeApi, loadSavedSearch, saveLead } from "@/lib/search-store";
import { loadSettings } from "@/lib/settings";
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

export async function POST(request: Request) {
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
  const search = await loadSavedSearch(store, business, city);
  const kept = search?.kept.find((k) => k.index === index);
  if (!search || search.id !== searchId || !kept) return answer({ gone: true });

  const key = leadKey(search.id, index);
  const already = await store.get<unknown>(key);
  if (isSavedLead(already)) return answer(already);

  let read = inFlight.get(key);
  if (!read) {
    read = readBusiness(store, search, kept).finally(() =>
      inFlight.delete(key),
    );
    inFlight.set(key, read);
  }
  return answer(await read);
}

async function readBusiness(
  store: Store,
  search: SavedSearch,
  kept: KeptBusiness,
): Promise<PullAnswer> {
  const { api, error } = chooseScrapeApi();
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
    await saveLead(store, search.id, kept.index, { lead });
    return { lead };
  } catch (error) {
    if (error instanceof RetryLater) return { retryAfter: error.seconds };
    // The cause goes to the server log for the developer. The page shows only that this business could not be read.
    console.error(
      `[one-star-lead] reading business ${kept.index} of "${search.business} in ${search.city}" failed`,
      error,
    );
    await saveLead(store, search.id, kept.index, { failed: true });
    return { failed: true };
  }
}
