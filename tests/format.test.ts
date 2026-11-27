import { describe, expect, it } from "vitest";
import { ago } from "@/lib/format";

describe("ago", () => {
  it("counts calendar days, not 24-hour periods", () => {
    const now = new Date("2026-11-26T07:55:00Z");
    expect(ago("2026-11-26T01:00:00Z", now)).toBe("today");
    // Under 24 hours earlier, but on the day before.
    expect(ago("2026-11-25T08:16:00Z", now)).toBe("yesterday");
    expect(ago("2026-11-23T23:59:00Z", now)).toBe("3 days ago");
  });
});
