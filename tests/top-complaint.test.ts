// A complaint is "the top complaint" only when it clearly leads.
import { describe, expect, it } from "vitest";
import { topComplaint, type ThemeCount } from "@/lib/pitch";

const t = (id: string, count: number): ThemeCount => ({ id, name: id, short: id, count, pitch: true });

describe("top complaint", () => {
  it("is the one complaint that leads, from two mentions up", () => {
    expect(topComplaint([t("calls", 4), t("price", 2), t("late", 1)])).toEqual({ kind: "one", theme: t("calls", 4) });
  });

  it("is a tie when two complaints share the top count", () => {
    expect(topComplaint([t("calls", 3), t("price", 3), t("late", 1)])).toEqual({ kind: "tie", themes: [t("calls", 3), t("price", 3)] });
  });

  it("is none when no complaint is mentioned more than once", () => {
    expect(topComplaint([t("calls", 1), t("price", 1), t("late", 1), t("rude", 0)])).toEqual({ kind: "none", distinct: 3 });
  });

  it("is null when no complaint is mentioned at all", () => {
    expect(topComplaint([t("calls", 0)])).toBeNull();
  });
});
