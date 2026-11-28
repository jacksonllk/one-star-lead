// Theme counting, the top complaint, and which business type a search uses.
import { describe, expect, it } from "vitest";
import { countThemes, pitchTheme, type Labels } from "@/lib/pitch";
import { allowedThemes, knownSearchTerms, businessTypeFor, THEMES } from "@/lib/themes";
import type { Review } from "@/lib/types";

const home = businessTypeFor("plumbers").type;

const review = (id: string): Review => ({
  id,
  rating: 1,
  isoDate: "2026-10-01T00:00:00Z",
  text: "x",
  textEnglish: null,
  language: "en",
  ownerReplied: false,
});
const reviews = ["a", "b", "c", "d", "e", "f", "g", "h", "i"].map(review);

// 4 arrival, 4 price, 3 quotes, 2 phone, 1 quality, 1 off topic, 1 review with an unknown label (counts as off topic).
const labels: Labels = {
  a: ["Missed or vague arrival times", "Price and billing surprises"],
  b: ["Missed or vague arrival times", "Quotes never followed up"],
  c: ["Missed or vague arrival times", "Calls and messages go unanswered"],
  d: ["Missed or vague arrival times", "Price and billing surprises"],
  e: ["Price and billing surprises", "Quotes never followed up"],
  f: ["Price and billing surprises", "Quotes never followed up", "Calls and messages go unanswered"],
  g: ["Work or service quality"],
  h: [],
  i: ["Invented theme"],
};

describe("themes.json", () => {
  it("builds every business type without errors, each with at least 3 pitch themes", () => {
    for (const entry of THEMES.businessTypes) {
      const { type: set } = businessTypeFor(entry.searchTerms[0] ?? "something unlisted");
      expect(set.id).toBe(entry.id);
      expect(set.themes.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("lists each search term in one business type only", () => {
    const seen = new Map<string, string>();
    for (const entry of THEMES.businessTypes) {
      for (const t of entry.searchTerms) {
        expect(seen.get(t), `"${t}" is in ${seen.get(t)} and ${entry.id}`).toBeUndefined();
        seen.set(t, entry.id);
      }
    }
  });

  it("matches what people type, including extra words and plurals", () => {
    const id = (typed: string) => businessTypeFor(typed).type.id;
    expect(id("Plumbers")).toBe("home-services");
    expect(id("emergency plumbers")).toBe("home-services");
    expect(id("  heating and cooling ")).toBe("home-services");
    expect(id("law firms")).toBe("professional");
    expect(id("pet stores")).toBe("retail");
    expect(id("med spa")).toBe("clinics");
    expect(id("day spa")).toBe("salons");
    expect(id("garage door repair")).toBe("home-services");
    expect(id("B&B")).toBe("hotels");
    expect(id("schools")).toBe("education");
    expect(id("sushi restaurants")).toBe("restaurants");
    expect(id("assisted living")).toBe("senior-care");
    expect(id("wedding photographers")).toBe("events");
    expect(id("escape rooms")).toBe("venues");
    expect(id("car dealerships")).toBe("repair");
    expect(id("phone repair")).toBe("repair");
    expect(id("towing")).toBe("home-services");
    expect(id("marketing agency")).toBe("professional");
  });

  it("uses the general type for a search that is not listed, and says so", () => {
    expect(businessTypeFor("car washes")).toMatchObject({ listed: false, type: { id: "general" } });
    expect(businessTypeFor("")).toMatchObject({ listed: false, type: { id: "general" } });
    expect(businessTypeFor("dentists").listed).toBe(true);
  });

  it("lets a review be labelled with the set's themes plus the shared ones", () => {
    expect(allowedThemes(home)).toEqual([...home.themes.map((t) => t.name), "Work or service quality", "Rude or pushy staff", "Cleanliness", "Dishonest or misleading", "Reckless driving by staff", "Pushed to buy more than needed"]);
  });

  it("lists every search term once for suggestions", () => {
    const terms = knownSearchTerms();
    expect(new Set(terms).size).toBe(terms.length);
    expect(terms.length).toBeGreaterThan(400);
  });
});

describe("theme counts", () => {
  const counts = countThemes(reviews, labels, home);

  it("counts each theme once per review, most mentions first, ties in themes.json order", () => {
    expect(counts.total).toBe(9);
    expect(counts.themes.slice(0, 5)).toEqual([
      { id: "arrival", name: "Missed or vague arrival times", short: "Missed arrivals", count: 4, pitch: true },
      { id: "price", name: "Price and billing surprises", short: "Price surprises", count: 4, pitch: true },
      { id: "quote", name: "Quotes never followed up", short: "No quote follow-up", count: 3, pitch: true },
      { id: "unreachable", name: "Calls and messages go unanswered", short: "Unanswered calls", count: 2, pitch: true },
      { id: "quality", name: "Work or service quality", short: "Poor service", count: 1, pitch: false },
    ]);
    expect(counts.offTopic).toBe(2);
  });

  it("never picks a shared theme as the pitch", () => {
    const onlyQuality = countThemes(reviews.slice(0, 3), { a: ["Work or service quality"], b: ["Rude or pushy staff"] }, home);
    expect(pitchTheme(onlyQuality, home)).toBeNull();
  });
});
