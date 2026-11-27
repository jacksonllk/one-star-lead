import { describe, expect, it } from "vitest";
import { resultsPath, searchFromPath } from "@/lib/links";

describe("search addresses", () => {
  it("reads back the search a results path names", () => {
    const path = resultsPath("plumbers", "Austin, TX");
    expect(path).toBe("/search/plumbers/Austin%2C%20TX");
    expect(searchFromPath(path)).toEqual({ business: "plumbers", city: "Austin, TX" });
    expect(searchFromPath(`${path}/3`)).toEqual({ business: "plumbers", city: "Austin, TX" });
  });

  it("ignores other pages and the old /s/ address", () => {
    expect(searchFromPath("/")).toBeNull();
    expect(searchFromPath("/s/plumbers/Austin")).toBeNull();
    expect(searchFromPath("/search/plumbers")).toBeNull();
  });
});
