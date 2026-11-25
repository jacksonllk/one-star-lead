import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_TAG, mapsSearchUrl, savedResponseName, savingResponsesOn, withSavedResponses, type ScrapeApi } from "../lib/context";

const searchBody = {
  url: mapsSearchUrl("plumbers", "Springfield, ZZ"),
  formats: { parse: true },
  parseParams: { type: "prebuilt" as const, parser: "google-maps" as const },
  tags: [APP_TAG],
};
const reviewsBody = {
  url: "https://www.google.com/maps/place/?q=place_id:synthetic-1",
  formats: { parse: true },
  parseParams: { type: "prebuilt" as const, parser: "google-maps-reviews" as const, sort: "newest" as const, limit: 100 },
  tags: [APP_TAG],
};

let dir = "";
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

const fakeApi = (answer: number): ScrapeApi => ({
  scrape: vi.fn(async () => ({ parsed: { data: { answer } } as never, key_metadata: { credits_consumed: 1 } })),
});

describe("saving responses", () => {
  it("is on only when SAVE_RESPONSES is true outside production", () => {
    expect(savingResponsesOn({})).toBe(false);
    expect(savingResponsesOn({ SAVE_RESPONSES: "true", NODE_ENV: "development" })).toBe(true);
    expect(savingResponsesOn({ SAVE_RESPONSES: "true", NODE_ENV: "production" })).toBe(false);
    expect(savingResponsesOn({ SAVE_RESPONSES: "1", NODE_ENV: "development" })).toBe(false);
  });

  it("names a file by parser, search words and request", () => {
    expect(savedResponseName(searchBody)).toMatch(/^google-maps-plumbers-in-springfield-zz-[0-9a-f]{12}\.json$/);
    expect(savedResponseName(reviewsBody)).toMatch(/^google-maps-reviews-[0-9a-f]{12}\.json$/);
    expect(savedResponseName(reviewsBody)).not.toBe(savedResponseName({ ...reviewsBody, parseParams: { ...reviewsBody.parseParams, limit: 300 } }));
  });

  it("saves each request once, with the request beside the response", async () => {
    dir = mkdtempSync(join(tmpdir(), "osl-saved-"));
    await withSavedResponses(fakeApi(1), dir).scrape(searchBody);
    const second = await withSavedResponses(fakeApi(2), dir).scrape(searchBody);

    expect(second.parsed).toEqual({ data: { answer: 2 } });
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    const saved = JSON.parse(readFileSync(join(dir, files[0]), "utf8"));
    expect(saved.request).toEqual(searchBody);
    expect(saved.response.parsed).toEqual({ data: { answer: 1 } });
  });

  it("returns the response when the file cannot be written", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    dir = mkdtempSync(join(tmpdir(), "osl-saved-"));
    // A file where the folder should be, so the folder cannot be made.
    const blocked = join(dir, "file");
    writeFileSync(blocked, "not a folder");

    const response = await withSavedResponses(fakeApi(3), join(blocked, "sub")).scrape(searchBody);
    expect(response.parsed).toEqual({ data: { answer: 3 } });
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});
