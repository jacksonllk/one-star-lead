// Acceptance test 1: 20 search results become a list of every business that passes the filter, with a reason for every skip.
import { describe, expect, it } from "vitest";
import { ParseFailed, toBusinesses } from "@/lib/adapter";
import { filterBusinesses, isSharedSite, mainCountry, websiteDomain } from "@/lib/filter";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { mapsSearchParsed } from "./fixtures/synthetic";

const businesses = toBusinesses(mapsSearchParsed());
const { kept, skipped } = filterBusinesses(businesses, DEFAULT_SETTINGS);

describe("search filter (test 1)", () => {
  it("reads all 20 results", () => {
    expect(businesses).toHaveLength(20);
    expect(businesses[0]).toMatchObject({ name: "Northside Pipe Co", reviewCount: 630, phone: "+1 512-555-0101" });
  });

  it("keeps every business that passes the filter, in Google's order", () => {
    expect(kept.map((b) => b.name)).toEqual([
      "Northside Pipe Co",
      "Lakeview Drains",
      "Harbor Pipe Works",
      "Brightwater Plumbing",
      "Cedar Street Plumbers",
      "Oak Ember Home Services",
      "Fairway Rooter",
      "Metro Leak Pros",
      "Riverbend Plumbing",
      "Stonegate Drain Service",
      "No Website Plumbing",
      "Eleventh Eligible Plumbing",
      "Twelfth Eligible Plumbing",
      "Serves An Area Plumbing",
    ]);
    expect(kept.length + skipped.length).toBe(20);
  });

  it("stops at the maxBusinesses setting", () => {
    const capped = filterBusinesses(businesses, { ...DEFAULT_SETTINGS, maxBusinesses: 10 });
    expect(capped.kept).toEqual(kept.slice(0, 10));
  });

  it("skips closed, duplicate-website and out-of-range businesses, each with a reason", () => {
    expect(skipped).toEqual([
      { name: "Closed Forever Plumbing", reason: "closed" },
      { name: "Harbor Pipe Works East", reason: "same_website" },
      { name: "Tiny New Plumber", reason: "too_few_reviews" },
      { name: "Mega Home Services Inc", reason: "too_many_reviews" },
      { name: "Away For Winter Plumbing", reason: "closed" },
      { name: "Same City Name Abroad Plumbing", reason: "other_country" },
    ]);
  });

  it("keeps the duplicate with more reviews, wherever it appears", () => {
    const flipped = [...businesses].reverse();
    const result = filterBusinesses(flipped, { ...DEFAULT_SETTINGS, maxBusinesses: 20 });
    expect(result.kept.map((b) => b.name)).toContain("Harbor Pipe Works");
    expect(result.skipped).toContainEqual({ name: "Harbor Pipe Works East", reason: "same_website" });
  });

  it("never treats two businesses on Facebook as the same website", () => {
    expect(kept.map((b) => b.name)).toEqual(expect.arrayContaining(["Cedar Street Plumbers", "Oak Ember Home Services"]));
    expect(isSharedSite("m.facebook.com")).toBe(true);
    expect(isSharedSite("harborpipeworks.example")).toBe(false);
  });

  it("reads review limits from settings", () => {
    const result = filterBusinesses(businesses, { minReviews: 0, maxReviews: 100_000, maxBusinesses: 20 });
    expect(result.skipped.map((s) => s.reason)).toEqual(["closed", "same_website", "closed", "other_country"]);
  });

  it("skips results in another country and keeps results with no country", () => {
    const all = filterBusinesses(businesses, { ...DEFAULT_SETTINGS, maxBusinesses: 20 });
    expect(all.kept.map((b) => b.name)).toContain("Serves An Area Plumbing");
    expect(all.kept.map((b) => b.name)).not.toContain("Same City Name Abroad Plumbing");
  });

  it("finds the main country, ignoring results without one", () => {
    expect(mainCountry(businesses)).toBe("US");
    expect(mainCountry([])).toBeNull();
  });

  it("normalises website domains", () => {
    expect(websiteDomain("https://WWW.Example.example/path")).toBe("example.example");
    expect(websiteDomain("example.example")).toBe("example.example");
    expect(websiteDomain(null)).toBeNull();
    expect(websiteDomain("not a url")).toBeNull();
  });

  it("throws a clear error when the parse failed", () => {
    expect(() => toBusinesses({ success: false, data: null, error_code: "NOT_FOUND" })).toThrow(ParseFailed);
  });

  it("returns an empty list for no matches", () => {
    expect(toBusinesses({ success: true, data: { results: [] } })).toEqual([]);
  });
});
