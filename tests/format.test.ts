import { describe, expect, it } from "vitest";
import { ago, percent } from "@/lib/format";

describe("ago", () => {
  it("counts calendar days, not 24-hour periods", () => {
    const now = new Date("2026-11-26T07:55:00Z");
    expect(ago("2026-11-26T01:00:00Z", now)).toBe("today");
    // Under 24 hours earlier, but on the day before.
    expect(ago("2026-11-25T08:16:00Z", now)).toBe("yesterday");
    expect(ago("2026-11-23T23:59:00Z", now)).toBe("3 days ago");
  });
});

describe("owner replies", () => {
  it("drop the greeting to the reviewer and any sentence that names a person", async () => {
    const { replyWords } = await import("@/lib/quotes");
    const allowed = new Set(["lakeview", "plumbing"]);
    expect(replyWords("Hi Sarah, we are sorry the visit ran late. Our team will call you today.", allowed)).toBe(
      "we are sorry the visit ran late. Our team will call you today.",
    );
    expect(replyWords("Thank you for the feedback. Mike will reach out to fix it.", allowed)).toBe("Thank you for the feedback.");
  });
});

describe("dates", () => {
  it("use one US format app wide", async () => {
    const { shortDate } = await import("@/lib/format");
    expect(shortDate("2026-11-01T15:00:00Z")).toBe("Nov 1, 2026");
  });

  it("turn a reply's relative date into an approximate day, as precise as Google says", async () => {
    const { replyWhen } = await import("@/lib/adapter");
    const { approxDate } = await import("@/lib/format");
    const now = new Date("2026-11-27T10:00:00Z");
    expect(approxDate(replyWhen("16 hours ago", now)!)).toBe("Nov 26, 2026");
    expect(approxDate(replyWhen("3 days ago", now)!)).toBe("Nov 24, 2026");
    expect(approxDate(replyWhen("a week ago", now)!)).toBe("Nov 20, 2026");
    expect(approxDate(replyWhen("2 months ago", now)!)).toBe("Sep 2026");
    expect(approxDate(replyWhen("a year ago", now)!)).toBe("2025");
    expect(replyWhen("yesterday", now)).toBeNull();
  });
});

describe("matched words in quotes", () => {
  it("are found in the original text, whatever its punctuation and case", async () => {
    const { findMatch } = await import("@/lib/quotes");
    const text = "Ran a snake in the line and Charged me $557. Feel completely ripped-off.";
    expect(findMatch(text, "charged me $557")).toEqual([28, 43]);
    expect(text.slice(...findMatch(text, "ripped off")!)).toBe("ripped-off");
    expect(findMatch(text, "never called back")).toBeNull();
    expect(findMatch(text, undefined)).toBeNull();
  });

  it("shows small shares with one decimal, so 1 of 69 reads 1.4%, and larger ones whole", () => {
    expect(percent(1 / 69)).toBe("1.4%");
    expect(percent(1 / 99)).toBe("1%");
    expect(percent(0.0951)).toBe("9.5%");
    expect(percent(0.0996)).toBe("10%");
    expect(percent(0.4167)).toBe("42%");
    expect(percent(0)).toBe("0%");
  });
});

