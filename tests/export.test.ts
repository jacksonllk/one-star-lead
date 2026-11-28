// "Export as CSV": which businesses the file holds, what each column says, and that cells are safe to open.
// Made-up sample data only (lib/sample-data.ts). No live calls.
import { describe, expect, it } from "vitest";
import { keywordClassifier } from "@/lib/classifier";
import { CSV_COLUMNS, csvCell, csvFileName, exportedLeads, leadRows, toCsv } from "@/lib/export";
import { allowedNames } from "@/lib/names";
import { createSampleApi } from "@/lib/sample-data";
import { runSearch } from "@/lib/search";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { complaintCount, rankForPeriod } from "@/lib/stats";
import { businessTypeById } from "@/lib/themes";

async function sample() {
  const result = await runSearch({ api: createSampleApi(), business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS, classify: keywordClassifier });
  const type = businessTypeById(result.typeId);
  const ranked = rankForPeriod(result.leads, type, new Date(), 6);
  const allowed = allowedNames([...result.leads.map((l) => l.business.name), result.city]);
  return { result, type, ranked, allowed };
}

describe("lead export", () => {
  it("holds only the businesses whose bad reviews mention the chosen complaint, most mentions first", async () => {
    const { ranked } = await sample();
    const top = ranked.flatMap((r) => r.stats.themes.themes).find((t) => t.count > 0)!;
    const rows = exportedLeads(ranked, top.id);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(complaintCount(r.stats, top.id)).toBeGreaterThan(0);
    // Most mentions first, among the businesses with enough bad reviews and then among the rest, which go last
    // (lib/stats.ts rankForPeriod).
    const ranked2 = rankForPeriod(rows.map((r) => r.lead), (await sample()).type, new Date(), 6, top.id);
    expect(ranked2.map((r) => r.stats.enough)).toEqual([...ranked2.map((r) => r.stats.enough)].sort((a, b) => Number(b) - Number(a)));
    for (const enough of [true, false]) {
      const counts = ranked2.filter((r) => r.stats.enough === enough).map((r) => complaintCount(r.stats, top.id));
      expect([...counts].sort((a, b) => b - a)).toEqual(counts);
    }
  });

  it("fills every column with evidence, numbers in their own columns, and no drafted text", async () => {
    const { ranked, allowed } = await sample();
    const rows = leadRows({ ranked, search: "Plumbers in Austin, TX", checkedOn: "2026-11-27T10:00:00Z", complaint: null, label: "6 months", allowed });
    expect(rows.length).toBe(exportedLeads(ranked, null).length);
    for (const row of rows) expect(row).toHaveLength(CSV_COLUMNS.length);
    const at = (name: (typeof CSV_COLUMNS)[number]) => CSV_COLUMNS.indexOf(name);
    const row = rows.find((r) => r[at("Complaint")] !== "")!;
    expect(row[at("Period")]).toBe("Last 6 months");
    expect(row[at("Complaint share of bad reviews (%)")]).toMatch(/^\d+(\.\d)?$/);
    expect(Number(row[at("Bad reviews with this complaint")])).toBeLessThanOrEqual(Number(row[at("Bad reviews")]));
    expect(row[at("Google Maps link")]).toContain("query_place_id=");
    expect(row[at("Rank")]).toBe(String(rows.indexOf(row) + 1));
    expect(row[at("Search")]).toBe("Plumbers in Austin, TX");
    expect(row[at("Checked on")]).toBe("Nov 27, 2026");
    expect(row[at("Key fact")]).toMatch(/^\d+(\.\d)?% \(\d+ of \d+\) of their bad reviews are about .+\.$/);
    expect(CSV_COLUMNS.join(" ")).not.toMatch(/email|draft|text message/i);
  });

  it("makes cells safe in a spreadsheet: quotes escaped, formulas disarmed, UTF-8 marked", () => {
    expect(csvCell('said "never"')).toBe('"said ""never"""');
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("-5 stars")).toBe("\"'-5 stars\"");
    const file = toCsv([["a", "b"]]);
    expect(file.startsWith("﻿\"Rank\"")).toBe(true);
    expect(file.endsWith('"a","b"\r\n')).toBe(true);
  });

  it("names the file after the search, the complaint and the day", () => {
    const day = new Date("2026-11-27T10:00:00Z");
    expect(csvFileName("plumbers", "Austin, TX", "Calls not returned", day)).toBe("plumbers-austin-tx-calls-not-returned-2026-11-27.csv");
    expect(csvFileName("plumbers", "Austin, TX", null, day)).toBe("plumbers-austin-tx-top-complaints-2026-11-27.csv");
  });
});
