import { loadSearchResult } from "@/lib/search-store";
import { getStore } from "@/lib/store";

/** The saved search for a results or business page address, with every business read so far. Null when it has not run, has expired, or was saved by an older version. */
export async function loadSearch(
  params: Promise<{ business: string; city: string }>,
) {
  const { business, city } = await params;
  const b = decodeURIComponent(business);
  const c = decodeURIComponent(city);
  const store = getStore().store;
  const result = store ? await loadSearchResult(store, b, c) : null;
  return { business: b, city: c, result };
}
