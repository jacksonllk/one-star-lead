import { isCurrentResult, searchKey } from "@/lib/search";
import { getStore } from "@/lib/store";

/** The saved search for a results or business page address, or null when it has not run, has expired, or was saved by an older version. */
export async function loadSearch(
  params: Promise<{ business: string; city: string }>,
) {
  const { business, city } = await params;
  const b = decodeURIComponent(business);
  const c = decodeURIComponent(city);
  const saved = await getStore().store?.get<unknown>(searchKey(b, c));
  const result = isCurrentResult(saved) ? saved : null;
  return { business: b, city: c, result };
}
