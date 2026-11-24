import { describe, expect, it } from "vitest";
import {
  addRecent,
  formatRecent,
  parseRecent,
  type RecentSearch,
} from "@/lib/recent";

const search = (business: string, city: string): RecentSearch => ({
  business,
  city,
  createdAt: "2026-11-24T10:00:00.000Z",
});

describe("recent searches cookie", () => {
  it("reads back what it writes", () => {
    const list = addRecent([], search("roofers", "Denver, CO"));
    expect(parseRecent(formatRecent(list))).toEqual(list);
  });

  it("moves a repeated search to the top instead of listing it twice", () => {
    let list = addRecent([], search("roofers", "Denver, CO"));
    list = addRecent(list, search("gyms", "Leeds, UK"));
    list = addRecent(list, search("Roofers ", "denver, co"));
    expect(list.map((s) => s.business)).toEqual(["Roofers ", "gyms"]);
  });

  it("keeps the newest 10", () => {
    let list: RecentSearch[] = [];
    for (let i = 0; i < 12; i++)
      list = addRecent(list, search(`trade ${i}`, "Austin, TX"));
    expect(list).toHaveLength(10);
    expect(list[0].business).toBe("trade 11");
  });

  it("gives an empty list for a missing, damaged or edited cookie", () => {
    expect(parseRecent(undefined)).toEqual([]);
    expect(parseRecent("not json")).toEqual([]);
    expect(parseRecent('{"business":"x"}')).toEqual([]);
    expect(
      parseRecent(
        '[{"business":1,"city":"x","createdAt":"y"}, {"business":"ok","city":"Austin, TX","createdAt":"y"}]',
      ),
    ).toEqual([{ business: "ok", city: "Austin, TX", createdAt: "y" }]);
  });
});
