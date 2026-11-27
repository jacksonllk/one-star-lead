/**
 * Search settings. Defaults are here. A self-hoster overrides them in settings.json at the repo root.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Settings = {
  /**
   * The review-count range a results page starts with. The user can change it on the page, and only businesses inside
   * it are read. The maximum keeps big regional firms from filling the first reads, because Google lists them first.
   */
  minReviews: number;
  maxReviews: number;
  /** The period a results page opens on, in months: 3, 6, 12 or 24. Changing it on the page needs no new call. */
  recentMonths: number;
  /**
   * Businesses read at a time: a new search reads this many, and "Read the next" reads this many more. One Maps search
   * returned 160 to 187 businesses from 25 Nov (tests/fixtures/local), so a search keeps them all and reads only some.
   */
  readBatch: number;
  /**
   * Newest reviews pulled per business, in one call. 1,000 is the most context.dev returns, and any limit costs the
   * same 1 credit (measured 25 Nov). The longest period counts only what these reach back to.
   */
  reviewsPulled: number;
  /** Each kept review is cut to this many characters. */
  reviewChars: number;
  /** Signs the email draft. */
  senderName: string;
};

export const DEFAULT_SETTINGS: Settings = {
  minReviews: 10,
  maxReviews: 3000,
  recentMonths: 6,
  readBatch: 20,
  reviewsPulled: 1000,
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
