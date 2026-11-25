// End to end on made-up data: search, filter, pull, keep, sort, rank. The Wednesday checkpoint, as a test.
import { describe, expect, it } from "vitest";
import { keywordClassifier } from "@/lib/classifier";
import { MAX_QUOTE_WORDS, quoteFor, quotesForTheme } from "@/lib/quotes";
import { createSampleApi } from "@/lib/sample-data";
import { findBusinesses, isCurrentSearch, isSavedLead, leadKey, pullLead, runSearch, searchKey, splitReviews } from "@/lib/search";
import { loadSearchResult, saveLead } from "@/lib/search-store";
import { createMemoryStore } from "@/lib/store/memory";
import { complaintCount, leadStats, marketStats, parsePeriod, pendingBusinesses, PERIODS, periodLabel, rankForPeriod } from "@/lib/stats";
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
    expect(result.leads.length).toBe(result.kept.length);
    expect(result.kept.length + result.skipped.length).toBe(20);
    expect(result.kept.map((k) => k.index)).toEqual(result.kept.map((_, i) => i + 1));
    expect(result.leads.map((l) => l.index)).toEqual([...result.leads.map((l) => l.index)].sort((a, b) => a - b));
    expect(result.skipped.map((s) => s.reason).sort()).toEqual(["closed", "same_website", "too_few_reviews", "too_many_reviews"]);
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

  it("finds a saved search whatever the case or spacing", () => {
    expect(searchKey(" Plumbers ", "Austin,  TX")).toBe(searchKey("plumbers", "austin, tx"));
  });
});

describe("reading businesses one at a time", () => {
  const steps = async () => {
    const api = createSampleApi();
    const search = await findBusinesses({ api, business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS });
    const store = createMemoryStore();
    await store.set(searchKey("plumbers", "Austin, TX"), search);
    return { api, search, store };
  };

  it("loads a search with the businesses read so far, and lists the rest as still to read", async () => {
    const { api, search, store } = await steps();
    const first = await pullLead({ api, search, kept: search.kept[0], settings: DEFAULT_SETTINGS, classify: keywordClassifier });
    await saveLead(store, search.id, 1, { lead: first });
    await saveLead(store, search.id, 2, { failed: true });

    const result = (await loadSearchResult(store, " Plumbers", "austin, tx"))!;
    expect(result.leads.map((l) => l.index)).toEqual([1]);
    expect(result.failed).toEqual([2]);
    expect(pendingBusinesses(result).map((k) => k.index)).toEqual(search.kept.slice(2).map((k) => k.index));
  });

  it("never mixes in businesses saved by an earlier run of the same search", async () => {
    const { search, store } = await steps();
    await saveLead(store, "an-earlier-run", 1, { failed: true });
    expect(leadKey(search.id, 1)).not.toBe(leadKey("an-earlier-run", 1));
    const result = (await loadSearchResult(store, "plumbers", "Austin, TX"))!;
    expect(result.failed).toEqual([]);
    expect(pendingBusinesses(result)).toHaveLength(search.kept.length);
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
        expect(s.good + s.neutral + s.bad).toBe(s.total);
        expect(s.total).toBeGreaterThanOrEqual(previous);
        previous = s.total;
        if (s.total) expect(s.badShare).toBeCloseTo(s.bad / s.total);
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
    const market = marketStats(ranked, type);
    expect(market.reviews).toBe(ranked.reduce((n, r) => n + r.stats.total, 0));
    expect(market.themes.map((t) => t.count)).toEqual([...market.themes.map((t) => t.count)].sort((a, b) => b - a));
    expect(market.themes.every((t) => t.share > 0 && t.share <= 1)).toBe(true);
  });

  it("reads a period from the address, falling back to the default", () => {
    expect(parsePeriod("12", 6)).toBe(12);
    expect(parsePeriod("7", 6)).toBe(6);
    expect(parsePeriod(null, 3)).toBe(3);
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
    expect(quotesForTheme(reviews, labels, {}, "Price")).toEqual(["Hidden fees again.", "Overcharged."]);
  });

  it("never shows the same quote twice", () => {
    const reviews = [
      { ...review("Booking kept failing."), id: "r1" },
      { ...review("Booking kept failing."), id: "r2" },
      { ...review("Could not book."), id: "r3" },
    ];
    const labels = { r1: ["Booking"], r2: ["Booking"], r3: ["Booking"] };
    expect(quotesForTheme(reviews, labels, {}, "Booking")).toEqual(["Booking kept failing.", "Could not book."]);
  });
});
