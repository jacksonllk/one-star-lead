// The sidebar list of searches: like a chat app's history, with names, pins and Delete that can be undone.
import { describe, expect, it } from "vitest";
import {
  addEntry,
  deleteEntry,
  dueForRemoval,
  entryTitle,
  parseEntries,
  pinEntry,
  renameEntry,
  restoreEntry,
  UNDO_SECONDS,
  visibleEntries,
  type SearchEntry,
} from "@/lib/recent";

const at = (minute: number) => `2026-11-25T10:${String(minute).padStart(2, "0")}:00.000Z`;
const add = (list: SearchEntry[], business: string, city: string, minute: number) =>
  addEntry(list, { business, city, createdAt: at(minute) });

describe("sidebar searches", () => {
  it("lists newest first, with pinned searches in their own group on top", () => {
    let list = add([], "roofers", "Denver, CO", 1);
    list = add(list, "gyms", "Leeds, UK", 2);
    list = add(list, "plumbers", "Austin, TX", 3);
    list = pinEntry(list, { business: "roofers", city: "Denver, CO" }, true);
    const { pinned, others } = visibleEntries(list);
    expect(pinned.map((e) => e.business)).toEqual(["roofers"]);
    expect(others.map((e) => e.business)).toEqual(["plumbers", "gyms"]);
  });

  it("keeps one entry for the same search in other words, with its name and pin", () => {
    let list = add([], "plumbers", "Austin, TX", 1);
    list = renameEntry(list, { business: "plumbers", city: "Austin, TX" }, "Austin pitch list");
    list = pinEntry(list, { business: "plumbers", city: "Austin, TX" }, true);
    list = add(list, "plumber", "austin, texas", 5);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ title: "Austin pitch list", pinned: true, createdAt: at(5) });
  });

  it("names a search by its words until renamed, and an empty name goes back to that", () => {
    let list = add([], "plumbers", "Austin, TX", 1);
    expect(entryTitle(list[0])).toBe("Plumbers in Austin, TX");
    list = renameEntry(list, list[0], "  Call   Monday ");
    expect(entryTitle(list[0])).toBe("Call Monday");
    list = renameEntry(list, list[0], "");
    expect(list[0].title).toBeNull();
  });

  it("hides a deleted search at once, brings it back with Undo, and removes it for good later", () => {
    let list = add([], "plumbers", "Austin, TX", 1);
    const now = new Date(at(10));
    list = deleteEntry(list, list[0], now);
    expect(visibleEntries(list).others).toHaveLength(0);
    expect(visibleEntries(restoreEntry(list, list[0])).others).toHaveLength(1);
    expect(dueForRemoval(list, new Date(now.getTime() + 1000)).remove).toHaveLength(0);
    const later = dueForRemoval(list, new Date(now.getTime() + (UNDO_SECONDS + 1) * 1000));
    expect(later.remove).toHaveLength(1);
    expect(later.keep).toHaveLength(0);
  });

  it("starts a deleted search afresh when it is searched again", () => {
    let list = add([], "plumbers", "Austin, TX", 1);
    list = renameEntry(list, list[0], "Old name");
    list = deleteEntry(list, list[0], new Date(at(2)));
    list = add(list, "plumbers", "Austin, TX", 3);
    expect(list[0]).toMatchObject({ title: null, deletedAt: null });
  });

  it("drops anything damaged when reading the saved list", () => {
    const good = add([], "plumbers", "Austin, TX", 1)[0];
    expect(parseEntries([good, { business: 1 }, null, "x"])).toEqual([good]);
    expect(parseEntries("not a list")).toEqual([]);
  });
});
