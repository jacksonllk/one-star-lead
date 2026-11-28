// One business against the others in its search, and the briefs built from it. Made-up sample data only.
import { describe, expect, it } from "vitest";
import { leadBrief, overallLines, searchBrief } from "@/lib/brief";
import { keywordClassifier } from "@/lib/classifier";
import { compareLead, focusComplaint, standing, standingWords, type Comparison } from "@/lib/compare";
import { createSampleApi } from "@/lib/sample-data";
import { runSearch } from "@/lib/search";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { leadStats, rankForPeriod } from "@/lib/stats";
import type { BusinessType } from "@/lib/themes";
import type { LeadResult } from "@/lib/search";

const leadStatsFor = (lead: LeadResult, type: BusinessType) => leadStats(lead, type, new Date(), 6);
import { businessTypeById } from "@/lib/themes";

async function ranked() {
  const result = await runSearch({ api: createSampleApi(), business: "plumbers", city: "Austin, TX", settings: DEFAULT_SETTINGS, classify: keywordClassifier });
  return rankForPeriod(result.leads, businessTypeById(result.typeId), new Date(), 6);
}

describe("comparison with the other businesses", () => {
  it("pools the others' reviews and leaves the business itself out", async () => {
    const all = await ranked();
    const target = all.find((r) => r.stats.bad > 0)!;
    const cmp = compareLead(target, all, null);
    expect(cmp.othersCount).toBe(all.length - 1);
    const others = all.filter((r) => r !== target);
    const replied = others.reduce((n, r) => n + r.stats.ownerReplied, 0);
    const bad = others.reduce((n, r) => n + r.stats.bad, 0);
    expect(cmp.replies.others).toBeCloseTo(replied / bad);
    expect(cmp.complaint?.count).toBe(target.stats.themes.themes.find((t) => t.count > 0)?.count);
  });

  it("follows the chosen complaint", async () => {
    const all = await ranked();
    const target = all.find((r) => r.stats.themes.themes.filter((t) => t.count > 0).length > 1)!;
    const second = target.stats.themes.themes.filter((t) => t.count > 0)[1];
    expect(compareLead(target, all, second.id).complaint?.id).toBe(second.id);
  });

  it("writes every share % first, then the counts", async () => {
    const all = await ranked();
    const target = all.find((r) => r.stats.bad > 0)!;
    for (const f of overallLines(compareLead(target, all, null), "6 months")) {
      expect(f.figure).toMatch(/^\d+(\.\d)?(%|★)$/);
      expect(f.others).toMatch(/^Competitor average: |^No competitors/);
    }
  });

  it("builds Markdown briefs with the facts, the contact and no drafted message", async () => {
    const all = await ranked();
    const target = all.find((r) => r.stats.bad > 0)!;
    const input = { business: target.lead.business, search: "Plumbers in Austin, TX", label: "6 months", cmp: compareLead(target, all, null), chosen: null, checkedOn: "2026-11-27T10:00:00Z", quotes: [{ text: "never called back", stars: 1, date: "2026-11-21T00:00:00Z" }] };
    const one = leadBrief(input);
    expect(one.startsWith(`## ${target.lead.business.name}`)).toBe(true);
    expect(one).toContain("### Compared with competitors overall");
    expect(one).not.toContain("What customers like");
    expect(one).toContain('- "never called back" (1★, Nov 21, 2026)');
    expect(one).not.toMatch(/Hi there|Subject:/);
    const all3 = searchBrief({ search: "Plumbers in Austin, TX", label: "6 months", checkedOn: "2026-11-27T10:00:00Z", reviews: 1200, badShare: 0.09, complaints: [{ short: "Calls not returned", share: 0.28 }], chosen: null, leads: [input] });
    expect(all3).toContain("# Plumbers in Austin, TX: what customers complain about");
    expect(all3).toContain("- calls not returned: 28% of bad reviews");
    expect(all3).toContain(`### ${target.lead.business.name}`);
    expect(all3).toContain("### Leads at a glance");
    expect(all3).toContain("read by One Star Lead on Nov 27, 2026");
    expect(one).toContain("About this data:");
  });

  it("leads with the chosen complaint, else the biggest gap above competitors, else the most mentioned", () => {
    const fact = (id: string, count: number, share: number, others: number | null) => ({ id, name: id, short: id, count, of: 20, share, others, latest: null });
    const cmp = { complaints: [fact("common", 8, 0.4, 0.38), fact("gap", 4, 0.2, 0.05), fact("once", 1, 0.05, 0)] } as unknown as Comparison;
    expect(focusComplaint(cmp, "common")).toMatchObject({ reason: "chosen", fact: { id: "common" } });
    expect(focusComplaint(cmp, null)).toMatchObject({ reason: "gap", fact: { id: "gap" } });
    const level = { complaints: [fact("common", 8, 0.4, 0.4)] } as unknown as Comparison;
    expect(focusComplaint(level, null)).toMatchObject({ reason: "most", fact: { id: "common" } });
  });

  it("judges figures as the page shows them, rounded, and always gives words with the colour", () => {
    expect(standing(4.84, 4.75, true, "rating")).toBe("level"); // both show as 4.8
    expect(standing(4.8, 4.7, true, "rating")).toBe("level"); // 0.1 star is too small to call
    expect(standing(4.8, 4.6, true, "rating")).toBe("better");
    expect(standing(0.01, 0.04, false)).toBe("better"); // 1% bad against 4%
    expect(standing(0.42, 0.18, false)).toBe("worse");
    expect(standing(0.31, 0.3, true)).toBe("level"); // 1 point apart
    expect(standing(1 / 69, 0.04, false)).toBe("better"); // 1.4% against 4%: 2.6 points
    expect(standingWords("worse", "18%")).toBe("Worse than competitors' 18%");
    expect(standingWords("level", "4.8★")).toBe("Similar to competitors' 4.8★");
    expect(standingWords("level", null)).toBe("No competitors to compare with");
  });

  it("names the day the rates start when the newest reviews do not reach the period's start", async () => {
    const all = await ranked();
    const target = all.find((r) => r.stats.bad > 0)!;
    const since = new Date(Date.now() - 25 * 86_400_000).toISOString();
    const lead = { ...target.lead, coverageStart: since };
    const type = businessTypeById("home-services");
    const partial = { lead, stats: leadStatsFor(lead, type) };
    const cmp = compareLead(partial, all, null);
    expect(cmp.since).toBe(since);
    const lines = overallLines(cmp, "6 months");
    expect(lines[0].line).toMatch(/^\(\d+ of \d+\) of their reviews since \w{3} \d{1,2}, \d{4} were bad/);
    expect(lines.some((l) => l.line.includes("in the last 6 months") && !l.line.includes("owner"))).toBe(false);
    const full = compareLead(target, all, null);
    expect(full.since).toBeNull();
    expect(overallLines(full, "6 months")[0].line).toContain("in the last 6 months");
  });

  it("takes competitors over the same days when a business's newest reviews start late", async () => {
    const all = await ranked();
    const target = all.find((r) => r.stats.bad > 0)!;
    const since = new Date(Date.now() - 25 * 86_400_000).toISOString();
    const lead = { ...target.lead, coverageStart: since };
    const cmp = compareLead({ lead, stats: leadStatsFor(lead, businessTypeById("home-services")) }, all, null);
    const from = Date.parse(since);
    const others = all.filter((r) => r.lead.index !== target.lead.index);
    const after = (day: string | null | undefined, l: LeadResult) =>
      Date.parse(day ?? "") >= Math.max(from, l.coverageStart ? Date.parse(l.coverageStart) : 0);
    const bad = others.reduce((n, r) => n + r.lead.badReviews.filter((x) => after(x.isoDate, r.lead)).length, 0);
    const total = bad + others.reduce((n, r) => n + r.lead.otherRatings.filter(([d]) => after(d, r.lead)).length, 0);
    expect(cmp.bad.others).toBeCloseTo(bad / total);
  });
});
