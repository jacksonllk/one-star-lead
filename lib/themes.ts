/**
 * Reads themes.json: the complaint themes, and which business type a search uses.
 * A search for a business type that is not listed uses the "general" type, so every search can be sorted.
 */
import themesFile from "../themes.json";

type ThemeEntry = {
  name: string;
  /** The label in chips and tables. Falls back to the name. */
  short?: string;
  pitch?: boolean;
  phrase?: string;
  sentence?: string;
  angle?: string;
  offer?: string;
  offerShort?: string;
  keywords: string[];
};

type TypeEntry = { id: string; label: string; audience: string; themes: string[]; searchTerms: string[] };

type PraiseEntry = { id: string; name: string; short: string; keywords: string[] };

export type ThemesConfig = {
  themes: Record<string, ThemeEntry>;
  sharedThemes: string[];
  businessTypes: TypeEntry[];
  /** What good reviews praise, the same for every business type. */
  praise: PraiseEntry[];
};

/** A theme that can be the pitch, with its offer already filled for the business type's audience. */
export type PitchTheme = {
  id: string;
  name: string;
  short: string;
  /** Fits "{n} recent reviews mention {phrase}". */
  phrase: string;
  /** Fits "{n} of the {M} bad reviews … say {sentence}." */
  sentence: string;
  angle: string;
  /** Fits "I {offer}." */
  offer: string;
  /** A full clause for the text message, such as "I build text updates for that". */
  offerShort: string;
  keywords: string[];
};

/** A theme that is counted but never pitched, such as rude staff. */
export type SharedTheme = { id: string; name: string; short: string; keywords: string[] };

export type BusinessType = {
  id: string;
  label: string;
  audience: string;
  themes: PitchTheme[];
  shared: SharedTheme[];
};

export const GENERAL_TYPE_ID = "general";

export const THEMES: ThemesConfig = themesFile as ThemesConfig;

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function buildType(entry: TypeEntry, config: ThemesConfig): BusinessType {
  const themes = entry.themes.map((id): PitchTheme => {
    const t = config.themes[id];
    if (!t || t.pitch === false || !t.phrase || !t.sentence || !t.angle || !t.offer || !t.offerShort) {
      throw new Error(`themes.json: business type "${entry.id}" lists "${id}", which is missing or not a pitch theme`);
    }
    return {
      id,
      name: t.name,
      short: t.short ?? t.name,
      phrase: t.phrase,
      sentence: t.sentence,
      angle: t.angle,
      offer: t.offer.replaceAll("{audience}", entry.audience),
      offerShort: t.offerShort,
      keywords: t.keywords,
    };
  });
  const shared = config.sharedThemes.map((id): SharedTheme => {
    const t = config.themes[id];
    if (!t) throw new Error(`themes.json: shared theme "${id}" is missing`);
    return { id, name: t.name, short: t.short ?? t.name, keywords: t.keywords };
  });
  return { id: entry.id, label: entry.label, audience: entry.audience, themes, shared };
}

export type BusinessMatch = {
  type: BusinessType;
  /** False when the search is not listed and the general type is used. */
  listed: boolean;
};

/**
 * The business type for what the user typed. An exact search term wins. Otherwise the longest search term
 * found inside the typed words wins, so "emergency plumbers" is home services and "med spa" beats "spa".
 * Anything else uses the general type.
 */
export function businessTypeFor(typed: string, config: ThemesConfig = THEMES): BusinessMatch {
  const text = normalise(typed);
  const general = config.businessTypes.find((b) => b.id === GENERAL_TYPE_ID);
  if (!general) throw new Error('themes.json: the "general" business type is missing');

  let best: { entry: TypeEntry; length: number } | null = null;
  if (text) {
    const padded = ` ${text} `;
    for (const entry of config.businessTypes) {
      for (const t of entry.searchTerms) {
        const term = normalise(t);
        if (!term) continue;
        if (term === text) return { type: buildType(entry, config), listed: true };
        if (padded.includes(` ${term} `) && (!best || term.length > best.length)) best = { entry, length: term.length };
      }
    }
  }
  return best ? { type: buildType(best.entry, config), listed: true } : { type: buildType(general, config), listed: false };
}

/** A business type by its id, as saved with a search. Unknown ids get the general type. */
export function businessTypeById(id: string, config: ThemesConfig = THEMES): BusinessType {
  const entry = config.businessTypes.find((b) => b.id === id) ?? config.businessTypes.find((b) => b.id === GENERAL_TYPE_ID);
  if (!entry) throw new Error('themes.json: the "general" business type is missing');
  return buildType(entry, config);
}

/** Every theme name a review can be labelled with for this business type: its pitch themes, then the shared ones. */
export function allowedThemes(business: BusinessType): string[] {
  return [...business.themes.map((t) => t.name), ...business.shared.map((t) => t.name)];
}

/** Search terms to suggest in the search box. */
export function knownSearchTerms(config: ThemesConfig = THEMES): string[] {
  return [...new Set(config.businessTypes.flatMap((b) => b.searchTerms))];
}
