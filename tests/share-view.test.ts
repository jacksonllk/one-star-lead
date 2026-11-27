// Acceptance test 4, data half: the share view receives nothing it must not show.
// The page half (rendered HTML) runs the same findLeaks check once the pages exist.
import { describe, expect, it } from "vitest";
import { toBusinesses, toReviews } from "@/lib/adapter";
import { filterBusinesses, keepBadReviews } from "@/lib/filter";
import { countThemes } from "@/lib/pitch";
import { rankLeads, toLead } from "@/lib/rank";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { findLeaks, maskLead, businessWord, type Secrets } from "@/lib/share-view";
import { businessTypeFor } from "@/lib/themes";
import { mapsReviewsParsed, mapsSearchParsed, NOW } from "./fixtures/synthetic";

const set = businessTypeFor("plumbers").type;
const { kept } = filterBusinesses(toBusinesses(mapsSearchParsed()));
const bad = keepBadReviews(toReviews(mapsReviewsParsed()), NOW, DEFAULT_SETTINGS);
const leads = rankLeads(kept.map((b, i) => toLead(b, bad.slice(0, Math.max(0, bad.length - i)))));
const masked = leads.map((lead, i) =>
  maskLead(lead, i + 1, "plumbers", countThemes(lead.badReviews, {}, set).themes),
);

const secrets: Secrets = {
  names: kept.map((b) => b.name),
  phones: kept.flatMap((b) => (b.phone ? [b.phone] : [])),
  emails: ["owner@northsidepipe.example"],
  ratings: [...new Set(kept.flatMap((b) => (b.rating === null ? [] : [b.rating])))],
  // A count under 100 ("12") also appears as a rank or a bad-review count, and cannot identify a business on its own.
  reviewCounts: kept.map((b) => b.reviewCount).filter((n) => n >= 100),
  reviewTexts: bad.map((r) => r.text),
};

describe("share view (test 4)", () => {
  it("labels each business with the searched word and its rank", () => {
    expect(masked.map((m) => m.label).slice(0, 3)).toEqual(["Plumber 1", "Plumber 2", "Plumber 3"]);
    expect(businessWord("auto repair shops")).toBe("Auto repair shop");
    expect(businessWord("glass")).toBe("Glass");
  });

  it("carries no name, contact, star rating, review count or review text", () => {
    for (const m of masked) {
      expect(Object.keys(m).sort()).toEqual(["badReviews", "enough", "label", "ownerReplied", "rank", "themes"]);
    }
    expect(findLeaks(JSON.stringify(masked), secrets)).toEqual([]);
  });

  it("catches each kind of leak", () => {
    const page = [
      "Northside Pipe Co",
      "call 512 555 0101",
      "OWNER@northsidepipe.example",
      "Stars 4.6",
      "Reviews 1,235",
      "they said: nobody showed up in the four-hour window",
    ].join(" | ");
    const leaks = findLeaks(page, { ...secrets, reviewCounts: [1235] });
    expect(leaks.map((l) => l.split(":")[0])).toEqual(["name", "email", "phone", "rating", "review count", "review words"]);
  });

  it("allows 5 words in a row from a review, but not 6", () => {
    expect(findLeaks("nobody showed up in the", secrets)).toEqual([]);
    expect(findLeaks("nobody showed up in the four", secrets)).toHaveLength(1);
  });

  it("does not mistake other numbers for a rating or count", () => {
    expect(findLeaks("Plumber 4 has 6 of 12 bad reviews. 34.6 and 4.65", { ...secrets, ratings: [4.6], reviewCounts: [12000] })).toEqual([]);
  });
});
