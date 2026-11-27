/**
 * Counts themes and fills the email and text templates (spec section 6).
 * Every number in a draft comes from these counts. The model only labels reviews. It writes nothing shown here.
 */
import type { Settings } from "./settings";
import type { PitchTheme, BusinessType } from "./themes";
import type { Review } from "./types";

/** Theme names per review id, as the classifier returned them after validation. A missing id means off topic. */
export type Labels = Record<string, string[]>;

/** `id` is the key of the theme in themes.json, used in page addresses (?complaint=unreachable). */
export type ThemeCount = { id: string; name: string; short: string; count: number; pitch: boolean };

export type ThemeCounts = {
  /** Kept bad reviews: the M in "N of M". */
  total: number;
  /** Every theme of the set plus the shared ones, most mentions first. Ties keep the themes.json order. Off-topic reviews are counted in `offTopic`. */
  themes: ThemeCount[];
  offTopic: number;
};

export function countThemes(reviews: Review[], labels: Labels, business: BusinessType): ThemeCounts {
  const pitchNames = new Set(business.themes.map((t) => t.name));
  const all = [...business.themes, ...business.shared];
  const byName = new Map(all.map((t) => [t.name, t]));
  const names = all.map((t) => t.name);
  const counts = new Map(names.map((n) => [n, 0]));
  let offTopic = 0;
  for (const review of reviews) {
    const themes = (labels[review.id] ?? []).filter((n) => counts.has(n));
    if (themes.length === 0) offTopic++;
    for (const name of new Set(themes)) counts.set(name, counts.get(name)! + 1);
  }
  const themes = names
    .map((name, order) => ({ id: byName.get(name)!.id, name, short: byName.get(name)!.short, count: counts.get(name)!, pitch: pitchNames.has(name), order }))
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .map(({ id, name, short, count, pitch }) => ({ id, name, short, count, pitch }));
  return { total: reviews.length, themes, offTopic };
}

/** A complaint leads only when at least this many bad reviews mention it: two different customers said the same thing (a guess, unverified). */
export const TOP_MIN = 2;

export type TopComplaint =
  /** One complaint leads. */
  | { kind: "one"; theme: ThemeCount }
  /** Two or more complaints share the top count. */
  | { kind: "tie"; themes: ThemeCount[] }
  /** No complaint appears in more than one bad review. `distinct` complaints, one review each. */
  | { kind: "none"; distinct: number };

/**
 * The top complaint, only when one clearly leads: mentioned in at least TOP_MIN bad reviews and more than any other.
 * Equal leaders are a tie. When no complaint is mentioned more than once, there is no top complaint. Null without any.
 */
export function topComplaint(themes: ThemeCount[]): TopComplaint | null {
  const mentioned = themes.filter((t) => t.count > 0);
  if (mentioned.length === 0) return null;
  const most = Math.max(...mentioned.map((t) => t.count));
  if (most < TOP_MIN) return { kind: "none", distinct: mentioned.length };
  const leaders = mentioned.filter((t) => t.count === most);
  return leaders.length === 1 ? { kind: "one", theme: leaders[0] } : { kind: "tie", themes: leaders };
}

/** The top pitch theme with at least one mention, or null when no pitch theme was mentioned. */
export function pitchTheme(counts: ThemeCounts, business: BusinessType): { theme: PitchTheme; count: number } | null {
  const top = counts.themes.find((t) => t.pitch && t.count > 0);
  if (!top) return null;
  return { theme: business.themes.find((t) => t.name === top.name)!, count: top.count };
}

export type Drafts = { subject: string; email: string; text: string };

const reviewWord = (n: number) => (n === 1 ? "review mentions" : "reviews mention");

/** The email and text drafts for one business. Every number comes from the counts. */
export function fillDrafts(
  pitch: { theme: PitchTheme; count: number },
  total: number,
  settings: Pick<Settings, "recentMonths" | "senderName">,
): Drafts {
  const { theme, count } = pitch;
  const subject = `${count} recent ${reviewWord(count)} ${theme.phrase}`;
  const email = [
    `Subject: ${subject}`,
    "",
    "Hi there,",
    "",
    `I read your recent Google reviews. ${count} of the ${total} bad reviews I read from the last ${settings.recentMonths} months say ${theme.sentence}.`,
    "",
    `I ${theme.offer}. Want a 2-minute demo?`,
    "",
    settings.senderName || "[Your name]",
  ].join("\n");
  const text = `Hi, I noticed ${count} recent ${reviewWord(count)} ${theme.phrase}. ${theme.offerShort}. Can I show you a 2-minute demo?`;
  return { subject, email, text };
}

