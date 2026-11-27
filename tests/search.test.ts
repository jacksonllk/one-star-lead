// End to end on made-up data: search, filter, pull, keep, sort, rank. The Wednesday checkpoint, as a test.
import { describe, expect, it } from "vitest";
import { keywordClassifier } from "@/lib/classifier";
import { namesSomeone } from "@/lib/names";
import { readPraise } from "@/lib/praise";
import { MAX_QUOTE_WORDS, quoteFor, quotesForTheme } from "@/lib/quotes";
import { createSampleApi, SAMPLE_BUSINESSES } from "@/lib/sample-data";
import { findBusinesses, isCurrentSearch, isSavedLead, leadKey, pullLead, runSearch, searchKey, splitReviews } from "@/lib/search";
import { loadEntries, loadLead, loadSavedSearch, loadSearchResult, saveEntries, saveLead, saveSearch } from "@/lib/search-store";
import { expiresAt, keepFor } from "@/lib/owner";
import { visibleEntries } from "@/lib/recent";
import { addEntry, deleteEntry } from "@/lib/recent";
import { createMemoryStore } from "@/lib/store/memory";
import { complaintCount, leadStats, marketStats, parsePeriod, pendingBusinesses, PERIODS, periodLabel, periodsFor, rankForPeriod } from "@/lib/stats";
import { businessTypeFor } from "@/lib/themes";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import type { Review } from "@/lib/types";

const run = (business: string, city: string, settings = DEFAULT_SETTINGS) =>
  runSearch({ api: createSampleApi(), business, city, settings, classify: keywordClassifier });

describe("a whole search on sample data", () => {
  it("keeps every business that passes the filter, in Google's order, with skips and their reasons", async () => {
    const result = await run("plumbers", "Austin, TX");
    expect(result.typeId).toBe("home-services");
    expect(result.listed).toBe(true);
    expect(result.kept.length + result.skipped.length).toBe(SAMPLE_BUSINESSES);
    expect(result.kept.map((k) => k.index)).toEqual(result.kept.map((_, i) => i + 1));
    expect(result.skipped.map((s) => s.reason).sort()).toEqual(["closed", "same_website"]);
    // The first batch: 20 businesses inside the starting range, in Google's order. The chain-sized one is left out.
    const inRangeKept = result.kept.filter((k) => k.business.reviewCount >= 10 && k.business.reviewCount <= 3000);
    expect(result.wanted).toEqual(inRangeKept.slice(0, 20).map((k) => k.index));
    expect(result.leads.map((l) => l.index)).toEqual(result.wanted);
    expect(result.failed).toEqual([]);
  });

  it("keeps bad reviews whole and only the day and stars of the others, with no reviewer data", async () => {
    const result = await run("dentists", "Leeds, UK");
    for (const lead of result.leads) {
      for (const r of lead.badReviews) expect(r.rating).toBeLessThanOrEqual(2);
      for (const [day, stars] of lead.otherRatings) {
        expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(stars).toBeGreaterThanOrEqual(3);
      }
    }
    expect(JSON.stringify(result)).not.toContain("Sample Reviewer");
  });

  it("splits reviews into bad ones and day-and-stars for the rest", () => {
    const r = (id: string, rating: number | null, isoDate: string | null): Review => ({ id, rating, isoDate, text: "", textEnglish: null, language: null, ownerReplied: false });
    const { badReviews, otherRatings } = splitReviews([r("a", 1, "2026-11-20T10:00:00Z"), r("b", 5, "2026-11-19T10:00:00Z"), r("c", 3, null), r("d", 2, "2026-11-01T10:00:00Z")]);
    expect(badReviews.map((x) => x.id)).toEqual(["a", "d"]);
    expect(otherRatings).toEqual([["2026-11-19", 5]]);
  });

  it("gives the same result for the same search, and uses general themes for an unlisted business", async () => {
    const a = await run("car washes", "Denver");
    const b = await run("car washes", "Denver");
    expect(a.leads.map((l) => l.business.name)).toEqual(b.leads.map((l) => l.business.name));
    expect(a).toMatchObject({ typeId: "general", listed: false });
  });

  it("treats a search saved by an older version as out of date", async () => {
    const current = await findBusinesses({ api: createSampleApi(), business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    expect(isCurrentSearch(current)).toBe(true);
    expect(isCurrentSearch({ ...current, version: 2, kept: undefined, leads: [] })).toBe(false);
    expect(isCurrentSearch(null)).toBe(false);
    expect(isSavedLead({ lead: { reviews: [] } })).toBe(false);
    expect(isSavedLead({ failed: true })).toBe(true);
  });

  it("finds a saved search whatever the case, spacing, punctuation, plural or state name", () => {
    const key = searchKey("local", "plumbers", "Austin, TX");
    for (const [b, c] of [[" Plumbers ", "Austin,  TX"], ["plumber", "austin,tx"], ["Plumbers", "Austin, Texas"], ["PLUMBERS", "austin tx"]]) {
      expect(searchKey("local", b, c)).toBe(key);
    }
    expect(searchKey("local", "auto repair shops", "Kansas City, Missouri")).toBe(searchKey("local", "auto repair shop", "Kansas City, MO"));
    expect(searchKey("local", "plumbers", "Austin")).not.toBe(key);
    expect(searchKey("local", "glass repair", "Reno, NV")).not.toBe(searchKey("local", "glas repair", "Reno, NV"));
  });
});

describe("reading businesses one at a time", () => {
  const steps = async () => {
    const api = createSampleApi();
    const search = await findBusinesses({ api, business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    const store = createMemoryStore();
    await store.set(searchKey("local", "plumbers", "Austin, TX"), search);
    return { api, search, store };
  };

  it("loads a search with the businesses read so far, and lists the rest as still to read", async () => {
    const { api, search, store } = await steps();
    const first = await pullLead({ api, search, kept: search.kept[0], settings: DEFAULT_SETTINGS, classify: keywordClassifier });
    await saveLead(store, "local", search, search.kept[0], { lead: first });
    await saveLead(store, "local", search, search.kept[1], { failed: true });

    const result = (await loadSearchResult(store, "local", " Plumbers", "austin, tx"))!;
    expect(result.leads.map((l) => l.index)).toEqual([1]);
    expect(result.failed).toEqual([2]);
    expect(pendingBusinesses(result).map((k) => k.index)).toEqual(search.wanted!.slice(2));
  });

  it("never mixes in businesses saved by an earlier run of the same search", async () => {
    const { search, store } = await steps();
    await saveLead(store, "local", { ...search, id: "an-earlier-run" }, search.kept[0], { failed: true });
    expect(leadKey(search.id, 1)).not.toBe(leadKey("an-earlier-run", 1));
    const result = (await loadSearchResult(store, "local", "plumbers", "Austin, TX"))!;
    expect(result.failed).toEqual([]);
    expect(pendingBusinesses(result)).toHaveLength(search.wanted!.length);
  });
});

describe("sharing a business between searches", () => {
  it("reuses a business read by a differently worded search, at this search's position", async () => {
    const api = createSampleApi();
    const store = createMemoryStore();
    const a = await findBusinesses({ api, business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    const b = { ...a, id: "another-run", kept: [...a.kept].reverse().map((k, i) => ({ ...k, index: i + 1 })) };
    const lead = await pullLead({ api, search: a, kept: a.kept[0], settings: DEFAULT_SETTINGS, classify: keywordClassifier });
    await saveLead(store, "local", a, a.kept[0], { lead });

    const same = b.kept.find((k) => k.business.placeId === a.kept[0].business.placeId)!;
    const found = await loadLead(store, "local", b, same);
    expect(found && "lead" in found && found.lead.index).toBe(same.index);
    expect(found && "lead" in found && found.lead.badReviews).toEqual(lead.badReviews);
  });

  it("keeps a failed read to its own run, so another search tries again", async () => {
    const api = createSampleApi();
    const store = createMemoryStore();
    const a = await findBusinesses({ api, business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    await saveLead(store, "local", a, a.kept[0], { failed: true });
    expect(await loadLead(store, "local", { ...a, id: "another-run" }, a.kept[0])).toBeNull();
  });
});

describe("period stats", () => {
  const type = businessTypeFor("plumbers").type;
  const now = new Date();

  it("adds up good, neutral and bad for each period, and longer periods never count fewer", async () => {
    const result = await run("plumbers", "Austin, TX");
    for (const lead of result.leads) {
      let previous = -1;
      for (const months of PERIODS) {
        const s = leadStats(lead, type, now, months);
        expect(s.good + s.neutral + s.rateBad).toBe(s.total);
        expect(s.total).toBeGreaterThanOrEqual(previous);
        previous = s.total;
        if (s.total) expect(s.badShare).toBeCloseTo(s.rateBad / s.total);
      }
    }
  });

  it("marks a busy business whose newest reviews do not reach back to the period start", async () => {
    const result = await run("plumbers", "Austin, TX", { ...DEFAULT_SETTINGS, reviewsPulled: 100 });
    const busy = result.leads.find((l) => l.business.reviewCount === 2400)!;
    expect(busy.coverageStart).not.toBeNull();
    expect(leadStats(busy, type, now, 24).partial).toBe(true);
    const quiet = result.leads.find((l) => l.business.reviewCount < 200);
    if (quiet) expect(leadStats(quiet, type, now, 24).partial).toBe(false);
  });

  it("works out rates from the reviews read in full, and keeps every bad review found as evidence", async () => {
    const result = await run("plumbers", "Austin, TX");
    const base = result.leads[0];
    const day = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString();
    const badReview = (id: string, daysAgo: number) => ({ ...base.badReviews[0], id, rating: 1, isoDate: day(daysAgo) });
    // Newest reviews reach back 25 days: 71 good and 3 bad. The lowest-rated call found 20 older bad ones.
    const lead = {
      ...base,
      coverageStart: day(25),
      badReviews: [...[1, 5, 9].map((d) => badReview(`new${d}`, d)), ...Array.from({ length: 20 }, (_, i) => badReview(`old${i}`, 40 + i * 5))],
      otherRatings: Array.from({ length: 71 }, (_, i) => [day(i % 24), 5, undefined] as (typeof base.otherRatings)[number]),
    };
    const s = leadStats(lead, type, now, 6);
    expect(s.partial).toBe(true);
    expect(s.bad).toBe(23);
    expect(s.rateBad).toBe(3);
    expect(s.total).toBe(74);
    expect(s.badShare).toBeCloseTo(3 / 74);
    expect(s.rating).toBeCloseTo((3 * 1 + 71 * 5) / 74);
  });

  it("ranks by bad reviews in the period, or by one complaint when it is chosen", async () => {
    const result = await run("plumbers", "Austin, TX");
    const ranked = rankForPeriod(result.leads, type, now, 6);
    const enough = ranked.filter((r) => r.stats.enough).map((r) => r.stats.bad);
    expect(enough).toEqual([...enough].sort((a, b) => b - a));
    const byCalls = rankForPeriod(result.leads, type, now, 6, "unreachable").filter((r) => r.stats.enough);
    const counts = byCalls.map((r) => complaintCount(r.stats, "unreachable"));
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });

  it("sums the market line and orders the complaint chips by mentions", async () => {
    const result = await run("plumbers", "Austin, TX");
    const ranked = rankForPeriod(result.leads, type, now, 12);
    const market = marketStats(ranked, type, new Set(["austin"]));
    expect(market.reviews).toBe(ranked.reduce((n, r) => n + r.stats.total, 0));
    expect(market.themes.map((t) => t.count)).toEqual([...market.themes.map((t) => t.count)].sort((a, b) => b - a));
    expect(market.themes.every((t) => t.share > 0 && t.share <= 1)).toBe(true);
  });

  it("reads a period from the address, falling back to the default", () => {
    expect(parsePeriod("12", 6)).toBe(12);
    expect(parsePeriod("7", 6)).toBe(6);
    expect(parsePeriod(null, 3)).toBe(3);
    // The demo offers 3 and 6 months only: a longer period in a link opens at 6.
    expect(parsePeriod("24", 6, periodsFor(true))).toBe(6);
    expect(parsePeriod("3", 6, periodsFor(true))).toBe(3);
    expect(parsePeriod(null, 12, periodsFor(true))).toBe(6);
    expect(periodsFor(false)).toEqual(PERIODS);
    expect(periodLabel(24)).toBe("2 years");
  });
});

describe("quotes", () => {
  const review = (text: string): Review => ({ id: "q", rating: 1, isoDate: null, text, textEnglish: null, language: "en", ownerReplied: false });

  it("quotes the sentence with the matched words", () => {
    expect(quoteFor(review("Nice van. They never called back after the visit. Bye."), "never called back")).toBe("They never called back after the visit.");
  });

  it("cuts a long sentence to 15 words around the match", () => {
    const long = "We booked them in March and then after a lot of back and forth they finally said the bill was double the quote for no reason at all.";
    const q = quoteFor(review(long), "double the quote");
    expect(q).toContain("double the quote");
    expect(q.replace(/…/g, "").split(" ").length).toBeLessThanOrEqual(MAX_QUOTE_WORDS);
  });

  it("picks up to 2 quotes for a theme", () => {
    const reviews = [review("Hidden fees again."), { ...review("Overcharged."), id: "r2" }, { ...review("Late."), id: "r3" }];
    reviews[0] = { ...reviews[0], id: "r1" };
    const labels = { r1: ["Price"], r2: ["Price"], r3: ["Late"] };
    expect(quotesForTheme(reviews, labels, {}, "Price", new Set())).toEqual(["Hidden fees again.", "Overcharged."]);
  });

  it("skips a bad-review quote that names someone", () => {
    const reviews = [
      { ...review("Mike was two hours late and never called."), id: "r1" },
      { ...review("The tech was two hours late."), id: "r2" },
    ];
    const labels = { r1: ["Late"], r2: ["Late"] };
    expect(quotesForTheme(reviews, labels, {}, "Late", new Set())).toEqual(["The tech was two hours late."]);
  });

  it("never shows the same quote twice", () => {
    const reviews = [
      { ...review("Booking kept failing."), id: "r1" },
      { ...review("Booking kept failing."), id: "r2" },
      { ...review("Could not book."), id: "r3" },
    ];
    const labels = { r1: ["Booking"], r2: ["Booking"], r3: ["Booking"] };
    expect(quotesForTheme(reviews, labels, {}, "Booking", new Set())).toEqual(["Booking kept failing.", "Could not book."]);
  });
});

describe("praise", () => {
  const good = (id: string, text: string, isoDate = "2026-11-20T10:00:00Z", rating = 5): Review => ({ id, rating, isoDate, text, textEnglish: null, language: "en", ownerReplied: false });

  it("tags good reviews of 8 or more words and skips short ones", () => {
    const { tags } = readPraise(
      [good("a", "They showed up right on time and the price was fair."), good("b", "Great service, would use again."), good("c", "Bad.", undefined, 1)],
      ["Northside Pipe Co", "Austin, TX"],
    );
    expect(tags.get("a")).toBe("ontime,price");
    expect(tags.has("b")).toBe(false);
    expect(tags.has("c")).toBe(false);
  });

  it("never quotes a sentence that names someone, but allows the business and city names", () => {
    const allowed = new Set(["northside", "austin"]);
    expect(namesSomeone("Mike was on time and very polite to us.", allowed)).toBe(true);
    expect(namesSomeone("He was on time and very polite to us.", allowed)).toBe(false);
    expect(namesSomeone("Service was fast and the price was fair.", allowed)).toBe(false);
    expect(namesSomeone("…Alex) did a great job on the pipes.", allowed)).toBe(true);
    expect(namesSomeone("Andrew from the office did an excellent job.", allowed)).toBe(true);
    expect(namesSomeone("Jason O was super responsive in an emergency.", allowed)).toBe(true);
    expect(namesSomeone("Peter was on time and fixed it.", allowed)).toBe(true);
    expect(namesSomeone("Kelly was on time and fixed it.", allowed)).toBe(true);
    expect(namesSomeone("Booking kept failing on their site.", allowed)).toBe(false);
    expect(namesSomeone("Our tech Mike was on time and very polite.", allowed)).toBe(true);
    expect(namesSomeone("Best plumber in Austin, and Northside was on time.", allowed)).toBe(false);
    expect(namesSomeone("On time on a Saturday, and I was impressed.", allowed)).toBe(false);
  });

  it("counts praise for the period and picks the newest quote in it", async () => {
    const result = await run("plumbers", "Austin, TX");
    const type = businessTypeFor("plumbers").type;
    const lead = result.leads.find((l) => leadStats(l, type, new Date(), 24).praise.read > 0)!;
    const s = leadStats(lead, type, new Date(), 24);
    expect(s.praise.themes.map((t) => t.count)).toEqual([...s.praise.themes.map((t) => t.count)].sort((a, b) => b - a));
    expect(s.praise.themes.every((t) => t.count <= s.praise.read && t.share > 0)).toBe(true);
    expect(s.praise.themes.some((t) => t.quote)).toBe(true);
    expect(JSON.stringify(lead)).not.toContain("would use again");
  });
});

describe("owners", () => {
  it("never shows one owner's search or businesses to another", async () => {
    const api = createSampleApi();
    const store = createMemoryStore();
    const search = await findBusinesses({ api, business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    const lead = await pullLead({ api, search, kept: search.kept[0], settings: DEFAULT_SETTINGS, classify: keywordClassifier });
    await saveSearch(store, "visitor-a", search);
    await saveLead(store, "visitor-a", search, search.kept[0], { lead });

    expect(await loadSearchResult(store, "visitor-a", "plumbers", "Austin, TX")).not.toBeNull();
    expect(await loadSearchResult(store, "visitor-b", "plumbers", "Austin, TX")).toBeNull();
    const other = { ...search, id: "visitor-b-run" };
    expect(await loadLead(store, "visitor-b", other, search.kept[0])).toBeNull();
  });

  it("reads every business again after Refresh, never another search's copy", async () => {
    const api = createSampleApi();
    const store = createMemoryStore();
    const search = await findBusinesses({ api, business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    const lead = await pullLead({ api, search, kept: search.kept[0], settings: DEFAULT_SETTINGS, classify: keywordClassifier });
    await saveLead(store, "local", search, search.kept[0], { lead });
    const refreshed = { ...search, id: "refreshed-run", fresh: true };
    expect(await loadLead(store, "local", refreshed, search.kept[0])).toBeNull();
    expect(await loadLead(store, "local", { ...refreshed, fresh: false }, search.kept[0])).not.toBeNull();
  });

  it("removes a deleted search and its businesses once Undo has run out", async () => {
    const api = createSampleApi();
    const store = createMemoryStore();
    const search = await findBusinesses({ api, business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    await saveSearch(store, "local", search);
    await saveLead(store, "local", search, search.kept[0], { failed: true });
    const deleted = deleteEntry(addEntry([], { business: "plumbers", city: "Austin, TX", createdAt: search.createdAt }), search, new Date("2026-11-25T10:00:00Z"));

    await saveEntries(store, "local", deleted, new Date("2026-11-25T10:00:30Z"));
    expect(await loadSavedSearch(store, "local", "plumbers", "Austin, TX")).not.toBeNull();
    await saveEntries(store, "local", deleted, new Date("2026-11-25T10:05:00Z"));
    expect(await loadSavedSearch(store, "local", "plumbers", "Austin, TX")).toBeNull();
    expect(await store.get(leadKey(search.id, search.kept[0].index))).toBeNull();
    expect(await loadEntries(store, "local")).toEqual([]);
  });

  it("keeps a self-hosted search until deleted, a signed-in visitor's for 30 days, and a demo visitor's for a day", () => {
    const now = Date.parse("2026-11-27T10:00:00Z");
    expect(keepFor(undefined, {}, now)).toEqual({});
    expect(keepFor(undefined, { PUBLIC_DEMO: "true" }, now)).toEqual({ ttlSeconds: 86400 });
    expect(keepFor(undefined, { CONTEXT_SIGN_IN: "true" }, now)).toEqual({ ttlSeconds: 30 * 86400 });
  });

  it("counts a search's expiry from when it ran, so its businesses never outlive or outlast it", () => {
    const signIn = { CONTEXT_SIGN_IN: "true" };
    const ran = "2026-11-01T10:00:00Z";
    // "Check 20 more" on day 10 saves the search and new businesses with the same end: Dec 1.
    expect(keepFor(ran, signIn, Date.parse("2026-11-11T10:00:00Z"))).toEqual({ ttlSeconds: 20 * 86400 });
    expect(expiresAt(ran, signIn)).toBe("2026-12-01T10:00:00.000Z");
    expect(expiresAt(ran, {})).toBeNull();
    // Past the end, a late write still expires within a minute.
    expect(keepFor(ran, signIn, Date.parse("2026-12-05T00:00:00Z"))).toEqual({ ttlSeconds: 60 });
  });

  it("hides a sidebar entry once its search has expired", () => {
    const entry = { business: "plumbers", city: "Austin, TX", title: null, pinned: false, createdAt: "2026-11-01T10:00:00Z", deletedAt: null };
    const list = [{ ...entry, expiresAt: "2026-12-01T10:00:00.000Z" }, { ...entry, business: "roofers" }];
    expect(visibleEntries(list, new Date("2026-11-30T10:00:00Z")).others).toHaveLength(2);
    expect(visibleEntries(list, new Date("2026-12-01T10:00:01Z")).others.map((e) => e.business)).toEqual(["roofers"]);
  });
});
