import { connection } from "next/server";
import { currentOwner } from "@/lib/owner";
import { entryTitle } from "@/lib/recent";
import { sameSearch } from "@/lib/search-words";
import {
  isOutdatedSearch,
  loadEntries,
  loadSearchResult,
} from "@/lib/search-store";
import { getStore } from "@/lib/store";

/**
 * The saved search for a results or business page address, with every business read so far and its name in the
 * sidebar. Null when it has not run, has expired, belongs to someone else, or was saved by an older version.
 */
export async function loadSearch(
  params: Promise<{ business: string; city: string }>,
) {
  await connection();
  const { business, city } = await params;
  const b = decodeURIComponent(business);
  const c = decodeURIComponent(city);
  const store = getStore().store;
  const owner = await currentOwner();
  if (!store || !owner)
    return { business: b, city: c, result: null, outdated: false, title: null };
  const result = await loadSearchResult(store, owner, b, c);
  const outdated = result ? false : await isOutdatedSearch(store, owner, b, c);
  const entry = result
    ? (await loadEntries(store, owner)).find(
        (e) => !e.deletedAt && sameSearch(e, result),
      )
    : undefined;
  return {
    business: b,
    city: c,
    result,
    outdated,
    title: result ? entryTitle(entry ?? { ...result, title: null }) : null,
  };
}
