import { describe, expect, it } from "vitest";
import { rankLeads, toLead } from "@/lib/rank";
import type { Business, Review } from "@/lib/types";

const business = (name: string, reviewCount: number): Business => ({
  placeId: name,
  name,
  rating: 4.5,
  reviewCount,
  website: null,
  phone: null,
  address: null,
  country: null,
  reviewsUrl: `https://search.google.com/local/reviews?placeid=${name}`,
  closed: false,
});

const reviews = (n: number, replied = 0): Review[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `r${i}`,
    rating: 1,
    isoDate: "2026-10-01T00:00:00Z",
    text: "late",
    textEnglish: null,
    language: "en",
    ownerReplied: i < replied,
  }));

describe("rank", () => {
  it("ranks by recent bad reviews, then by review count, then Google's order", () => {
    const ranked = rankLeads([
      toLead(business("A", 100), reviews(4)),
      toLead(business("B", 100), reviews(9)),
      toLead(business("C", 500), reviews(4)),
      toLead(business("D", 100), reviews(4)),
    ]);
    expect(ranked.map((l) => l.business.name)).toEqual(["B", "C", "A", "D"]);
  });

  it("puts businesses with fewer than 3 recent bad reviews last", () => {
    const ranked = rankLeads([toLead(business("Few", 9000), reviews(2)), toLead(business("Enough", 50), reviews(3))]);
    expect(ranked.map((l) => [l.business.name, l.enough])).toEqual([
      ["Enough", true],
      ["Few", false],
    ]);
  });

  it("counts owner replies among the kept bad reviews", () => {
    expect(toLead(business("A", 100), reviews(9, 2)).ownerReplied).toBe(2);
  });
});
