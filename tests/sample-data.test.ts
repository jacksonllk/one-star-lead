// The made-up reviews (lib/sample-data.ts): each sentence is filed under the complaint it stands for, and one business's
// reviews never repeat a sentence, so the app and the README GIFs never show the same words twice.
import { describe, expect, it } from "vitest";
import themes from "@/themes.json";
import { findMatch, normaliseText } from "@/lib/keywords";
import { namesSomeone } from "@/lib/names";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import {
  CLOSERS,
  createSampleApi,
  NEUTRAL,
  OPENERS,
  OWNER_REPLIES,
  PRAISE_CLOSERS,
  PRAISE_SENTENCES,
  SENTENCES,
} from "@/lib/sample-data";

const complaints = Object.entries(themes.themes as Record<string, { keywords: string[] }>);
const matches = (text: string) =>
  complaints.filter(([, t]) => findMatch(normaliseText(text), t.keywords)).map(([id]) => id);

describe("sample review text", () => {
  it("files each complaint sentence under its own complaint only", () => {
    for (const [id, list] of Object.entries(SENTENCES))
      for (const text of list) expect([text, matches(text)]).toEqual([text, id === "offtopic" ? [] : [id]]);
  });

  it("never trips the name filter, which would drop the sentence from the quotes", () => {
    for (const text of [...Object.values(SENTENCES).flat(), ...OPENERS, ...CLOSERS, ...PRAISE_SENTENCES, ...OWNER_REPLIES.flatMap((r) => r.split(/(?<=[.!?])\s+/))])
      expect([text, namesSomeone(text, new Set())]).toEqual([text, false]);
  });

  it("keeps openings, endings and 3-star reviews free of any complaint", () => {
    for (const text of [...OPENERS, ...CLOSERS, ...NEUTRAL]) expect([text, matches(text)]).toEqual([text, []]);
  });

  it("gives every praise sentence at least one compliment, and the endings none", () => {
    const praise = themes.praise as { keywords: string[] }[];
    const hits = (text: string) => praise.filter((p) => findMatch(normaliseText(text), p.keywords)).length;
    for (const text of PRAISE_SENTENCES) expect([text, hits(text) > 0]).toEqual([text, true]);
    for (const text of PRAISE_CLOSERS.filter(Boolean)) expect([text, hits(text)]).toEqual([text, 0]);
  });

  // The two chain-sized businesses (6,100 and 8,300 reviews) get over 80 bad reviews in 6 months, more than the
  // sentences on hand. They are outside the starting review range (lib/settings.ts), so a search does not read them.
  it("never repeats a sentence in the bad reviews of the last 6 months, for each business in the starting range", async () => {
    const api = createSampleApi();
    const list = await api.scrape({ url: "https://www.google.com/maps/search/plumbers+in+Austin,+TX/", parseParams: { parser: "google-maps" } } as never);
    const businesses = (list.parsed as unknown as { data: { results: { google_reviews_url: string; number_of_reviews: number }[] } }).data.results;
    const since = Date.now() - 183 * 86_400_000;
    for (const b of businesses.filter((b) => b.number_of_reviews <= DEFAULT_SETTINGS.maxReviews)) {
      const answer = await api.scrape({ url: b.google_reviews_url, parseParams: { parser: "google-maps-reviews", limit: 1000 } } as never);
      const reviews = (answer.parsed as unknown as { data: { reviews: { rating: number; isoDate: string; snippet: string }[] } }).data.reviews;
      const sentences = reviews
        .filter((r) => r.rating <= 2 && Date.parse(r.isoDate) >= since)
        .flatMap((r) => r.snippet.split(/(?<=[.!?])\s+/));
      expect(sentences.length - new Set(sentences).size).toBe(0);
    }
  });
});
