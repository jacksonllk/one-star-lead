import { describe, expect, it } from "vitest";
import { dailyLimit, DEFAULT_DAILY_SEARCHES, takeDemoSearch } from "@/lib/demo-cap";
import { retryAfterSeconds, RetryLater, runQueue } from "@/lib/queue";
import { createMemoryStore } from "@/lib/store/memory";

describe("demo daily cap", () => {
  it("allows searches up to the limit, then refuses", async () => {
    const store = createMemoryStore();
    const day = new Date("2026-11-25T10:00:00Z");
    expect(await takeDemoSearch(store, 2, day)).toBe(true);
    expect(await takeDemoSearch(store, 2, day)).toBe(true);
    expect(await takeDemoSearch(store, 2, day)).toBe(false);
  });

  it("starts again the next UTC day", async () => {
    const store = createMemoryStore();
    expect(await takeDemoSearch(store, 1, new Date("2026-11-25T23:59:00Z"))).toBe(true);
    expect(await takeDemoSearch(store, 1, new Date("2026-11-25T23:59:30Z"))).toBe(false);
    expect(await takeDemoSearch(store, 1, new Date("2026-11-26T00:00:10Z"))).toBe(true);
  });

  it("reads DEMO_DAILY_SEARCHES, falling back to the default", () => {
    expect(dailyLimit({})).toBe(DEFAULT_DAILY_SEARCHES);
    expect(dailyLimit({ DEMO_DAILY_SEARCHES: "20" })).toBe(20);
    expect(dailyLimit({ DEMO_DAILY_SEARCHES: "0" })).toBe(0);
    expect(dailyLimit({ DEMO_DAILY_SEARCHES: "many" })).toBe(DEFAULT_DAILY_SEARCHES);
  });
});

describe("request queue", () => {
  const noSleep = async () => {};

  it("runs at most 2 tasks at once and keeps the input order", async () => {
    let running = 0;
    let peak = 0;
    const results = await runQueue([1, 2, 3, 4, 5], async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return n * 10;
    });
    expect(peak).toBe(2);
    expect(results).toEqual([10, 20, 30, 40, 50].map((value) => ({ ok: true, value })));
  });

  it("waits for Retry-After, then retries", async () => {
    const waits: number[] = [];
    let calls = 0;
    const results = await runQueue(
      ["a"],
      async () => {
        calls++;
        if (calls < 3) throw new RetryLater(7);
        return "done";
      },
      { sleep: async (ms) => void waits.push(ms) },
    );
    expect(results).toEqual([{ ok: true, value: "done" }]);
    expect(waits).toEqual([7000, 7000]);
  });

  it("gives up after the retry limit, and one failure never stops the others", async () => {
    const results = await runQueue(
      ["limited", "broken", "fine"],
      async (item) => {
        if (item === "limited") throw new RetryLater(1);
        if (item === "broken") throw new Error("parse failed");
        return item;
      },
      { sleep: noSleep, maxRetries: 2 },
    );
    expect(results.map((r) => r.ok)).toEqual([false, false, true]);
  });

  it("reads Retry-After within 1 to 60 seconds", () => {
    expect(retryAfterSeconds("12")).toBe(12);
    expect(retryAfterSeconds("0.2")).toBe(1);
    expect(retryAfterSeconds("600")).toBe(60);
    expect(retryAfterSeconds(null)).toBe(5);
    expect(retryAfterSeconds("soon")).toBe(5);
  });
});
