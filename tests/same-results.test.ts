// Two wordings of one search ("Austin" and "Austin, TX") that find mostly the same businesses are one search.
import { describe, expect, it } from "vitest";
import { addEntry, deleteEntry } from "@/lib/recent";
import { RESULT_VERSION, sameResults, type SavedSearch } from "@/lib/search";
import { findSameResults, loadSavedSearch, saveAlias, saveSearch } from "@/lib/search-store";
import { createMemoryStore } from "@/lib/store/memory";
import type { Business } from "@/lib/types";

/** A saved search whose kept businesses have these place IDs. */
function search(city: string, placeIds: string[], over: Partial<SavedSearch> = {}): SavedSearch {
  return {
    version: RESULT_VERSION,
    id: `run-${city}`,
    business: "plumbers",
    city,
    typeId: "plumbers",
    typeLabel: "Plumbers",
    listed: true,
    createdAt: "2026-11-26T08:00:00.000Z",
    kept: placeIds.map((placeId, i) => ({ index: i + 1, business: { placeId, name: placeId, reviewCount: 50 } as Business })),
    skipped: [],
    ...over,
  };
}
const ids = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `p${from + i}`);

describe("same results", () => {
  it("counts 15 or more of 20 in common as one search, and 14 as two", () => {
    const tx = search("Austin, TX", ids(1, 20));
    expect(sameResults(tx, search("Austin", [...ids(1, 17), ...ids(31, 33)]))).toBe(true);
    expect(sameResults(tx, search("Austin", [...ids(1, 15), ...ids(31, 35)]))).toBe(true);
    expect(sameResults(tx, search("Austin", [...ids(1, 14), ...ids(31, 36)]))).toBe(false);
  });

  it("never joins different kinds of business, or unlisted kinds with other words", () => {
    const tx = search("Austin, TX", ids(1, 20));
    expect(sameResults(tx, search("Austin", ids(1, 20), { typeId: "roofers" }))).toBe(false);
    const tattoo = search("Austin, TX", ids(1, 20), { business: "tattoo", typeId: "general", listed: false });
    expect(sameResults(tattoo, search("Austin", ids(1, 20), { business: "barber", typeId: "general", listed: false }))).toBe(false);
    expect(sameResults(tattoo, search("Austin", ids(1, 20), { business: "tattoos", typeId: "general", listed: false }))).toBe(true);
  });

  it("opens the saved search for a new wording that found its businesses, and the wording costs nothing next time", async () => {
    const store = createMemoryStore();
    const tx = search("Austin, TX", ids(1, 20));
    await saveSearch(store, "local", tx);
    const list = addEntry([], { business: "plumbers", city: "Austin, TX", createdAt: tx.createdAt });
    const austin = search("Austin", [...ids(1, 17), ...ids(31, 33)]);

    const match = await findSameResults(store, "local", austin, list);
    expect(match?.id).toBe(tx.id);
    await saveAlias(store, "local", austin, match!);
    expect((await loadSavedSearch(store, "local", "plumber", "austin"))?.id).toBe(tx.id);
    // Another owner's searches never match.
    expect(await findSameResults(store, "visitor", austin, list)).toBeNull();
    expect(await loadSavedSearch(store, "visitor", "plumbers", "Austin")).toBeNull();
  });

  it("never matches a deleted search", async () => {
    const store = createMemoryStore();
    const tx = search("Austin, TX", ids(1, 20));
    await saveSearch(store, "local", tx);
    let list = addEntry([], { business: "plumbers", city: "Austin, TX", createdAt: tx.createdAt });
    list = deleteEntry(list, list[0], new Date());
    expect(await findSameResults(store, "local", search("Austin", ids(1, 20)), list)).toBeNull();
  });
});
