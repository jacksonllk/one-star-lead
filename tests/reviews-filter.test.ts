// Acceptance test 2: only recent bad reviews with text survive, at most 12, each cut to 600 characters,
// and no reviewer data or owner reply text is ever kept.
import { describe, expect, it } from "vitest";
import { toReviews } from "@/lib/adapter";
import { isRecent, keepBadReviews, prepareReviews } from "@/lib/filter";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { FAKE_REVIEWER, mapsReviewsParsed, NOW, REPLY_WITH_CONTACT } from "./fixtures/synthetic";

const all = toReviews(mapsReviewsParsed());
const kept = keepBadReviews(all, NOW, { ...DEFAULT_SETTINGS, recentMonths: 12 });

describe("reviews filter (test 2)", () => {
  it("reads all 30 reviews", () => {
    expect(all).toHaveLength(30);
  });

  it("keeps only rating 2 or lower, with text, from the last 12 months", () => {
    for (const r of kept) {
      expect(r.rating).not.toBeNull();
      expect(r.rating!).toBeLessThanOrEqual(2);
      expect(r.text.trim()).not.toBe("");
      expect(isRecent(r.isoDate, NOW, 12)).toBe(true);
    }
  });

  it("keeps every one of the 16 that qualify, newest first", () => {
    const qualifying = all.filter(
      (r) => r.rating !== null && r.rating <= 2 && r.text.trim() && isRecent(r.isoDate, NOW, 12),
    );
    expect(qualifying).toHaveLength(16);
    expect(kept).toHaveLength(16);
    const keptDates = kept.map((r) => Date.parse(r.isoDate!));
    expect(keptDates).toEqual([...keptDates].sort((a, b) => b - a));
  });

  it("keeps all ratings from the last 2 years for the period stats, with text only on bad ones", () => {
    const prepared = prepareReviews(all, NOW, DEFAULT_SETTINGS);
    expect(prepared.every((r) => isRecent(r.isoDate, NOW, 24))).toBe(true);
    expect(prepared.some((r) => r.rating === 3)).toBe(true);
    for (const r of prepared) if (r.rating! >= 3) expect(r.text).toBe("");
    expect(prepared.map((r) => r.id)).not.toContain("review-12"); // 800 days old
    expect(prepared.map((r) => r.id)).not.toContain("review-21"); // no rating
  });

  it("drops old, rating-only, blank and unrated reviews", () => {
    const ids = kept.map((r) => r.id);
    for (const id of ["review-11", "review-12", "review-13", "review-20", "review-21", "review-22"]) {
      expect(ids).not.toContain(id);
    }
  });

  it("cuts each review to 600 characters", () => {
    const long = kept.find((r) => r.id === "review-03")!;
    expect(long.text).toHaveLength(600);
    for (const r of kept) expect(r.text.length).toBeLessThanOrEqual(600);
  });

  it("keeps Google's English translation next to the original", () => {
    const spanish = kept.find((r) => r.id === "review-07")!;
    expect(spanish.language).toBe("es");
    expect(spanish.textEnglish).toBe("The technician arrived late and gave no notice.");
  });

  it("stores no reviewer, link or photo fields", () => {
    for (const r of all) {
      expect(Object.keys(r).sort()).toEqual(["id", "isoDate", "language", "ownerReplied", "ownerReply", "ownerReplyWhen", "rating", "text", "textEnglish"]);
    }
    const stored = JSON.stringify(all);
    for (const value of [FAKE_REVIEWER.name, FAKE_REVIEWER.thumbnail, FAKE_REVIEWER.link, "review-photo", "maps/reviews/synthetic"]) {
      expect(stored).not.toContain(value);
    }
  });

  it("drops the reply of a good review, which is only counted", () => {
    const good = { id: "g", rating: 5, isoDate: NOW.toISOString(), text: "Great work.", textEnglish: null, language: "en", ownerReplied: true, ownerReply: "Thanks!" };
    const [kept] = prepareReviews([good], NOW, DEFAULT_SETTINGS);
    expect(kept.ownerReplied).toBe(true);
    expect("ownerReply" in kept).toBe(false);
  });

  it("keeps the owner's reply on bad reviews, for the private view", () => {
    expect(all.find((r) => r.id === "review-01")!.ownerReplied).toBe(true);
    expect(all.find((r) => r.id === "review-01")!.ownerReply).toBe(REPLY_WITH_CONTACT);
    expect(all.find((r) => r.id === "review-02")!.ownerReply).toBeNull();
  });

  it("reads the month window from settings", () => {
    const threeMonths = keepBadReviews(all, NOW, { ...DEFAULT_SETTINGS, recentMonths: 3 });
    for (const r of threeMonths) expect(isRecent(r.isoDate, NOW, 3)).toBe(true);
    expect(threeMonths.length).toBeLessThan(kept.length);
  });
});
