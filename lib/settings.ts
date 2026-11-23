/**
 * Search settings. Defaults are here. A self-hoster overrides them in settings.json at the repo root.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Settings = {
  /** Skip businesses with fewer reviews than this. */
  minReviews: number;
  /** Skip businesses with more reviews than this. Very large counts are likely big companies. */
  maxReviews: number;
  /** Only bad reviews from the last this-many months count. */
  recentMonths: number;
  /** Businesses kept per search. */
  maxBusinesses: number;
  /** Lowest-rated reviews pulled per business. */
  reviewsPulled: number;
  /** Bad reviews kept per business. */
  maxBadReviews: number;
  /** Each kept review is cut to this many characters. */
  reviewChars: number;
  /** Signs the email draft. */
  senderName: string;
};

export const DEFAULT_SETTINGS: Settings = {
  minReviews: 30,
  maxReviews: 3000,
  recentMonths: 12,
  maxBusinesses: 10,
  reviewsPulled: 30,
  maxBadReviews: 12,
  reviewChars: 600,
  senderName: "",
};

/** Keys a self-hoster may set in settings.json, mapped to the setting names above. */
const FILE_KEYS: Record<string, keyof Settings> = {
  MIN_REVIEWS: "minReviews",
  MAX_REVIEWS: "maxReviews",
  RECENT_MONTHS: "recentMonths",
  SENDER_NAME: "senderName",
};

/** Merges settings.json over the defaults. Unknown keys and values of the wrong type are ignored. */
export function parseSettings(raw: unknown): Settings {
  const settings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== "object") return settings;
  for (const [fileKey, value] of Object.entries(raw as Record<string, unknown>)) {
    const key = FILE_KEYS[fileKey];
    if (!key) continue;
    if (key === "senderName") {
      if (typeof value === "string") settings.senderName = value.trim();
    } else if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
      settings[key] = value;
    }
  }
  return settings;
}

export function loadSettings(cwd: string = process.cwd()): Settings {
  const path = join(cwd, "settings.json");
  if (!existsSync(path)) return { ...DEFAULT_SETTINGS };
  return parseSettings(JSON.parse(readFileSync(path, "utf8")));
}
