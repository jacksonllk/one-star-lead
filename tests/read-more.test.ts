// Which businesses a search reads: the review range, the first batch, and "Read the next".
import { describe, expect, it } from "vitest";
import { keywordClassifier } from "@/lib/classifier";
import { nextToRead, parseRange, inRange, formatRange } from "@/lib/range";
import { createSampleApi } from "@/lib/sample-data";
import { businessKeys, findBusinesses, pullLead, searchKey, type SavedSearch } from "@/lib/search";
import { askToRead, loadSearchResult, saveLead } from "@/lib/search-store";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { createMemoryStore } from "@/lib/store/memory";

const START = { min: 10, max: 3000 };

describe("review range", () => {
  it("reads a range from the page address and falls back on anything else", () => {
    expect(parseRange("10-3000", START)).toEqual({ min: 10, max: 3000 });
    expect(parseRange("0-", START)).toEqual({ min: 0, max: null });
    expect(parseRange("500-20", START)).toEqual(START);
    expect(parseRange("ten-20", START)).toEqual(START);
    expect(parseRange(null, START)).toEqual(START);
    expect(formatRange({ min: 5, max: null })).toBe("5-");
  });

  it("includes both ends, and has no top when the maximum is empty", () => {
    expect(inRange(10, START)).toBe(true);
    expect(inRange(3000, START)).toBe(true);
    expect(inRange(3001, START)).toBe(false);
    expect(inRange(18_255, { min: 10, max: null })).toBe(true);
  });
});

describe("reading in batches", () => {
  const setup = async () => {
    const api = createSampleApi();
    const search = await findBusinesses({ api, business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    const store = createMemoryStore();
    await store.set(searchKey("local", "plumbers", "Austin, TX"), search);
    const target = { business: "plumbers", city: "Austin, TX", searchId: search.id };
    return { api, search, store, target };
  };

  it("keeps every business and asks for the first 20 inside the starting range, in Google's order", async () => {
    const { search } = await setup();
    expect(search.kept.length).toBeGreaterThan(40);
    const expected = search.kept.filter((k) => k.business.reviewCount >= 10 && k.business.reviewCount <= 3000).slice(0, 20);
    expect(search.wanted).toEqual(expected.map((k) => k.index));
  });

  it("picks the next businesses in Google's order, inside the range, skipping any already handled", () => {
    const kept = [5, 3000, 4000, 12, 200].map((reviewCount, i) => ({
      index: i + 1,
      business: { reviewCount } as SavedSearch["kept"][number]["business"],
    }));
    expect(nextToRead(kept, new Set([1]), START, 2)).toEqual([2, 4]);
    expect(nextToRead(kept, new Set(), { min: 0, max: null }, 10)).toEqual([1, 2, 3, 4, 5]);
  });

  it("adds the next batch to the saved search, until none are left in the range", async () => {
    const { search, store, target } = await setup();
    const inRangeCount = search.kept.filter((k) => k.business.reviewCount >= 10 && k.business.reviewCount <= 3000).length;
    const second = await askToRead(store, "local", target, START, 20);
    expect(second).toHaveLength(Math.min(20, inRangeCount - 20));
    const saved = (await loadSearchResult(store, "local", "plumbers", "Austin, TX"))!;
    expect(saved.wanted).toEqual([...search.wanted!, ...second!]);
    // The rest, then nothing.
    await askToRead(store, "local", target, START, 100);
    expect(await askToRead(store, "local", target, START, 20)).toEqual([]);
    // A wider range finds the businesses it left out.
    const wider = await askToRead(store, "local", target, { min: 0, max: null }, 20);
    expect(wider!.length).toBeGreaterThan(0);
    for (const i of wider!) {
      const n = search.kept.find((k) => k.index === i)!.business.reviewCount;
      expect(n < 10 || n > 3000).toBe(true);
    }
  });

  it("answers null for a search that ran again, or one saved before searches kept their whole list", async () => {
    const { search, store, target } = await setup();
    expect(await askToRead(store, "local", { ...target, searchId: "another-run" }, START, 20)).toBeNull();
    const old: SavedSearch = { ...search };
    delete old.wanted;
    await store.set(searchKey("local", "plumbers", "Austin, TX"), old);
    expect(await askToRead(store, "local", target, START, 20)).toBeNull();
  });

  it("never reads again a business the owner already read in another search", async () => {
    const { api, search, store, target } = await setup();
    // Another search read a business that this one has not asked for yet.
    const outside = search.kept.find((k) => !search.wanted!.includes(k.index) && k.business.reviewCount <= 3000)!;
    const lead = await pullLead({ api, search, kept: outside, settings: DEFAULT_SETTINGS, classify: keywordClassifier });
    await store.set(businessKeys("local", search.typeId, outside.business.placeId)[0], { lead });
    const result = (await loadSearchResult(store, "local", "plumbers", "Austin, TX"))!;
    expect(result.leads.map((l) => l.index)).toContain(outside.index);
    const next = await askToRead(store, "local", target, START, 100);
    expect(next).not.toContain(outside.index);
    // This run's own copies load too.
    await saveLead(store, "local", search, search.kept[0], { failed: true });
    expect((await loadSearchResult(store, "local", "plumbers", "Austin, TX"))!.failed).toEqual([search.kept[0].index]);
  });
});
