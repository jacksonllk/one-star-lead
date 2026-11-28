/**
 * The facts as sentences, % first, and the Markdown briefs built from them: "Copy for AI" on a business page and on
 * the results page. Markdown, because people paste these into ChatGPT, Claude, a CRM or Slack, and
 * headings and lists keep each fact apart. The page shows the same sentences (lib/compare.ts makes the numbers).
 */
import { focusComplaint, focusTitle, type ComplaintFact, type Comparison, type StrengthFact } from "./compare";
import { percent, shortDate } from "./format";
import { mapsLink } from "./links";
import type { Business } from "./types";

/** One fact: the figure first, what it counts, and the same figure at the other businesses. */
export type FactLine = { figure: string; line: string; others: string };

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const othersLine = (value: string | null) =>
  value === null ? "No competitors in this search to compare with." : `Competitor average: ${value}`;

export function complaintLine(c: ComplaintFact): FactLine {
  return {
    figure: percent(c.share),
    line: `(${c.count} of ${c.of}) of bad reviews are about ${lower(c.short)}`,
    others: othersLine(c.others === null ? null : percent(c.others)),
  };
}

export function strengthLine(s: StrengthFact, since: string | null = null): FactLine {
  return {
    figure: percent(s.share),
    line: `(${s.count} of ${s.of}) of good reviews${since ? ` since ${shortDate(since)}` : ""} compliment ${lower(s.name)}`,
    others: othersLine(s.others === null ? null : percent(s.others)),
  };
}

/** "Compared with competitors overall", in order: bad reviews, owner replies, the rating, the all-time rating. Missing data is left out. */
export function overallLines(cmp: Comparison, label: string): FactLine[] {
  const lines: FactLine[] = [];
  // The bad share and the rating cover only the reviews read in full: say from when, if that is not the whole period.
  const window = cmp.since ? `since ${shortDate(cmp.since)}` : `in the last ${label}`;
  const bad = cmp.bad;
  if (bad.share !== null)
    lines.push({
      figure: percent(bad.share),
      line: `(${bad.count} of ${bad.of}) of their reviews ${window} were bad`,
      others: othersLine(bad.others === null ? null : percent(bad.others)),
    });
  const r = cmp.replies;
  if (r.share !== null)
    lines.push({
      figure: percent(r.share),
      line: `(${r.replied} of ${r.of}) of bad reviews got an owner reply`,
      others: othersLine(r.others === null ? null : percent(r.others)),
    });
  const g = cmp.rating;
  if (g.period !== null)
    lines.push({
      figure: `${g.period.toFixed(1)}★`,
      line: `rating ${window}`,
      others: othersLine(g.others === null ? null : `${g.others.toFixed(1)}★`),
    });
  if (g.allTime !== null)
    lines.push({
      figure: `${g.allTime.toFixed(1)}★`,
      line: "all-time rating on Google",
      others: othersLine(g.othersAllTime === null ? null : `${g.othersAllTime.toFixed(1)}★`),
    });
  return lines;
}

const sentence = (f: FactLine) => `${f.figure} ${f.line}. ${f.others}${f.others.endsWith(".") ? "" : "."}`;

export type LeadBriefInput = {
  business: Business;
  /** "Plumbers in Austin, TX". */
  search: string;
  label: string;
  cmp: Comparison;
  /** The complaint chosen on the results page, if any. The brief leads with the same complaint as the page. */
  chosen: string | null;
  /** Customers' words about the complaint the brief leads with (lib/compare.ts focusComplaint). */
  quotes: { text: string; stars: number | null; date: string | null }[];
  /** When the search ran, ISO: the brief says how fresh its figures are. */
  checkedOn: string;
};

/**
 * What the figures mean, so an AI tool reading the brief does not have to guess. Definitions only: the brief never
 * tells the AI what to do with them.
 */
function aboutLines(label: string, checkedOn: string, othersCount: number | null): string[] {
  return [
    "About this data:",
    `- Source: public Google reviews, read by One Star Lead on ${shortDate(checkedOn)}, covering the last ${label}.`,
    "- Bad reviews have 1 or 2 stars. Good reviews have 4 or 5.",
    `- Competitors are the other businesses in the same search${othersCount === null ? "" : ` (${othersCount})`}. "Competitor average" combines all their reviews.`,
    "- Quotes are customers' own words. Sentences that name a person are left out.",
  ];
}

/** One lead as Markdown, in the business page's order: contact, the complaint it leads with, overall, every complaint, strengths. */
export function leadBrief({ business: b, search, label, cmp, chosen, quotes, checkedOn }: LeadBriefInput, level = 2): string {
  const h = "#".repeat(level);
  const out = [`${h} ${b.name}`, "", `${search}. Google reviews from the last ${label}, compared with ${cmp.othersCount} competitors in this search.`, ""];
  // On its own (a business page), the brief carries its definitions. Inside a list brief, the list says them once.
  if (level === 2) out.push(...aboutLines(label, checkedOn, cmp.othersCount), "");
  if (b.phone) out.push(`- Phone: ${b.phone}`);
  if (b.website) out.push(`- Website: ${b.website}`);
  if (b.address) out.push(`- Address: ${b.address}`);
  out.push(`- Google Maps: ${mapsLink(b)}`);
  const focus = focusComplaint(cmp, chosen);
  if (focus) {
    out.push("", `${h}# ${focusTitle(focus)}: ${lower(focus.fact.short)}`, "", `- ${sentence(complaintLine(focus.fact))}`);
    if (focus.fact.latest) out.push(`- Latest bad review about it: ${shortDate(focus.fact.latest)}.`);
    for (const q of quotes)
      out.push(`- "${q.text}"${q.stars !== null || q.date ? ` (${[q.stars !== null ? `${q.stars}★` : "", q.date ? shortDate(q.date) : ""].filter(Boolean).join(", ")})` : ""}`);
  }
  const overall = overallLines(cmp, label);
  if (overall.length) {
    out.push("", `${h}# Compared with competitors overall`, "");
    for (const f of overall) out.push(`- ${sentence(f)}`);
  }
  // Every other complaint. The one it leads with is already above, and listing it twice reads as two figures.
  const rest = cmp.complaints.filter((c) => c.id !== focus?.fact.id);
  if (rest.length) {
    out.push("", `${h}# ${focus ? "Other customer complaints" : "Customer complaints"}`, "");
    for (const c of rest) out.push(`- ${sentence(complaintLine(c))}`);
  }
  if (cmp.strengths.length) {
    out.push("", `${h}# Customer compliments`, "");
    for (const st of cmp.strengths.slice(0, 3)) out.push(`- ${sentence(strengthLine(st, cmp.since))}`);
  }
  return out.join("\n");
}

/** The whole list as Markdown for an AI tool: the market first, then each lead. */
export function searchBrief(input: {
  search: string;
  label: string;
  checkedOn: string;
  reviews: number;
  badShare: number;
  complaints: { short: string; share: number }[];
  chosen: string | null;
  leads: LeadBriefInput[];
}): string {
  const out = [
    `# ${input.search}: what customers complain about`,
    "",
    `${input.reviews.toLocaleString("en-US")} Google reviews from the last ${input.label} were checked, and ${percent(input.badShare)} were bad.`,
    "",
    ...aboutLines(input.label, input.checkedOn, null),
    "",
  ];
  if (input.complaints.length) {
    out.push("## Most common complaints", "");
    for (const c of input.complaints.slice(0, 6)) out.push(`- ${lower(c.short)}: ${percent(c.share)} of bad reviews`);
    out.push("");
  }
  out.push(
    input.chosen
      ? `## ${input.leads.length} businesses whose bad reviews mention ${lower(input.chosen)}`
      : `## ${input.leads.length} businesses with bad reviews`,
    "",
  );
  // An overview first, so an AI can compare the leads before reading each one in full.
  if (input.leads.length) {
    out.push("### Leads at a glance", "", "| # | Business | Lead complaint | Their share | Competitor average | Rating |", "|---|---|---|---|---|---|");
    input.leads.forEach((l, i) => {
      const f = focusComplaint(l.cmp, l.chosen)?.fact;
      const rating = l.cmp.rating.period === null ? "–" : `${l.cmp.rating.period.toFixed(1)}★`;
      out.push(
        `| ${i + 1} | ${l.business.name.replace(/\|/g, "/")} | ${f ? f.short : "–"} | ${f ? `${percent(f.share)} (${f.count} of ${f.of})` : "–"} | ${f && f.others !== null ? percent(f.others) : "–"} | ${rating} |`,
      );
    });
    out.push("");
  }
  out.push(input.leads.map((l) => leadBrief(l, 3)).join("\n\n"));
  return out.join("\n") + "\n";
}
