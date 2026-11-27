/**
 * Places for the City box: every town of more than 1,000 people worldwide, from GeoNames (data/places.tsv, built by
 * npm run places). Server only: the list is read from disk once per server process, about 5 MB.
 *
 * Each place has one name the app uses everywhere, its label: "Austin, TX" in the US, "Leeds, England, United Kingdom"
 * elsewhere. A search saved under a label is found again whatever the user typed, because typed text that names one
 * place is turned into that label before the search key is made (resolvePlace).
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type Place = {
  name: string;
  /** "Austin, TX" or "Leeds, England, United Kingdom". */
  label: string;
  /** What the suggestion shows after the name: "Texas, United States". */
  detail: string;
  population: number;
};

type Row = Place & {
  keys: string[];
  others: string[];
  country: string;
  countryCode: string;
  region: string;
  regionCode: string;
};
/** `own` is false for other names ("Londres" for London), which match only when typed in full. */
export type Index = {
  rows: Row[];
  byKey: { key: string; row: number; own: boolean }[];
};

/** Lowercase letters and digits only, accents removed: "São Paulo" -> "sao paulo". */
export function placeWords(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Short country names people type that differ from the country's name or code. */
const COUNTRY_WORDS: Record<string, string> = {
  uk: "GB",
  "great britain": "GB",
  britain: "GB",
  usa: "US",
  "united states of america": "US",
  america: "US",
  uae: "AE",
};

/** Builds the index from the file's text. Exported for tests, which pass a small list. */
export function indexPlaces(text: string): Index {
  const countries = new Map<string, string>();
  const regions = new Map<string, string>();
  const best = new Map<string, Row>();
  for (const line of text.split("\n")) {
    const f = line.split("\t");
    if (f[0] === "C") countries.set(f[1], f[2]);
    else if (f[0] === "A") regions.set(f[1], f[2]);
    else if (f[0] === "P") {
      const [, name, ascii, countryCode, regionCode, pop, others = ""] = f;
      const country = countries.get(countryCode) ?? countryCode;
      const regionName = regions.get(`${countryCode}.${regionCode}`) ?? "";
      const region =
        placeWords(regionName) === placeWords(name) ? "" : regionName;
      const us = countryCode === "US" && /^[A-Z]{2}$/.test(regionCode);
      const label = us
        ? `${name}, ${regionCode}`
        : [name, region, country].filter(Boolean).join(", ");
      const row: Row = {
        name,
        label,
        detail: [region, country].filter(Boolean).join(", "),
        population: Number(pop) || 0,
        keys: [...new Set([name, ascii || name].map(placeWords))],
        others: [...new Set(others.split(",").filter(Boolean).map(placeWords))],
        country,
        countryCode,
        region,
        regionCode: us ? regionCode : "",
      };
      // Two places with one label keep the bigger one, so a label always names one place.
      const same = best.get(label);
      if (!same || same.population < row.population) best.set(label, row);
    }
  }
  const rows = [...best.values()];
  const byKey = rows.flatMap((r, row) => [
    ...r.keys.map((key) => ({ key, row, own: true })),
    ...r.others
      .filter((k) => !r.keys.includes(k))
      .map((key) => ({ key, row, own: false })),
  ]);
  byKey.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { rows, byKey };
}

let index: Promise<Index> | null = null;
function loadIndex(): Promise<Index> {
  index ??= readFile(join(process.cwd(), "data", "places.tsv"), "utf8")
    .then(indexPlaces)
    .catch((error) => {
      // Without the list the City box takes any text, as before. The cause goes to the server log for the developer.
      console.error(
        "[one-star-lead] place list could not be read, so the City box shows no suggestions",
        error,
      );
      index = null;
      return { rows: [], byKey: [] };
    });
  return index;
}

/** Every place whose name starts with `prefix` (or equals it, when exact). */
function byName(ix: Index, prefix: string, exact: boolean): Row[] {
  let lo = 0;
  let hi = ix.byKey.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ix.byKey[mid].key < prefix) lo = mid + 1;
    else hi = mid;
  }
  const found = new Set<number>();
  for (
    let i = lo;
    i < ix.byKey.length && ix.byKey[i].key.startsWith(prefix);
    i++
  )
    if (ix.byKey[i].key === prefix || (!exact && ix.byKey[i].own))
      found.add(ix.byKey[i].row);
  return [...found].map((i) => ix.rows[i]);
}

/** True when a word after a comma names the place's region or country: "tx", "texas", "uk", "united kingdom". */
function inPlace(row: Row, word: string, partial: boolean): boolean {
  const names = [
    placeWords(row.region),
    row.regionCode.toLowerCase(),
    placeWords(row.country),
    row.countryCode.toLowerCase(),
  ].filter(Boolean);
  if (COUNTRY_WORDS[word] === row.countryCode) return true;
  return names.some((n) => (partial ? n.startsWith(word) : n === word));
}

/**
 * Splits typed text into a name and the words that place it: "Austin, TX" and "austin tx" both give "austin" in "tx".
 * Without commas, the last 1 to 3 words are tried as the region or country, longest name first.
 */
function readings(text: string): { name: string; within: string[] }[] {
  const parts = text.split(",").map(placeWords).filter(Boolean);
  if (parts.length === 0) return [];
  if (parts.length > 1) return [{ name: parts[0], within: parts.slice(1) }];
  const words = parts[0].split(" ");
  const out = [{ name: parts[0], within: [] as string[] }];
  for (let n = 1; n <= Math.min(3, words.length - 1); n++) {
    const name = words.slice(0, -n).join(" ");
    const tail = words.slice(-n);
    // "tx usa" may be one name ("united kingdom") or one word each (a region, then a country).
    out.push({ name, within: [tail.join(" ")] });
    if (n > 1) out.push({ name, within: tail });
  }
  return out;
}

const SUGGESTIONS = 6;
const score = (r: Row, name: string) =>
  (r.keys.includes(name) || r.others.includes(name) ? 10 : 1) *
  Math.max(r.population, 1);

/**
 * Up to 6 places for what is typed so far, biggest first, with an exact name ahead of a bigger near one. A name followed by a region or
 * country ("austin, te") is complete, so only places of exactly that name show.
 */
export async function suggestPlaces(
  text: string,
  list?: Index,
): Promise<Place[]> {
  const ix = list ?? (await loadIndex());
  const seen = new Set<Row>();
  const out: Row[] = [];
  for (const { name, within } of readings(text)) {
    if (name.length < 2) continue;
    const rows = byName(ix, name, within.length > 0)
      .filter((r) => within.every((w) => inPlace(r, w, true)))
      // Bigger places first, and an exact name counts as 10 times its size: "austin" puts Austin, TX before
      // Austintown, but "par" still puts Paris before the village of Par.
      .sort((a, b) => score(b, name) - score(a, name));
    for (const r of rows) {
      if (seen.has(r)) continue;
      seen.add(r);
      out.push(r);
      if (out.length === SUGGESTIONS) break;
    }
    if (out.length === SUGGESTIONS) break;
  }
  return out.map(({ name, label, detail, population }) => ({
    name,
    label,
    detail,
    population,
  }));
}

/** How much bigger the biggest place of a name must be to stand for that name alone: Austin, TX is 40 times Austin, MN. */
const CLEAR_LEAD = 5;

export type Resolved =
  | { kind: "place"; place: Place }
  /** Several places of this name and none clearly the main one, such as Springfield. */
  | { kind: "several"; name: string; places: Place[] }
  /** Not in the list (a smaller town, or another spelling): searched as typed. */
  | { kind: "unknown" };

/**
 * The one place typed text names. "Austin" is Austin, TX (the biggest by far). "Austin, MN" is Austin, MN.
 * "Springfield" is several, so the form asks which one before a paid search runs.
 */
export async function resolvePlace(
  text: string,
  list?: Index,
): Promise<Resolved> {
  const ix = list ?? (await loadIndex());
  for (const { name, within } of readings(text)) {
    const rows = byName(ix, name, true)
      .filter((r) => within.every((w) => inPlace(r, w, false)))
      .sort((a, b) => b.population - a.population);
    if (rows.length === 0) continue;
    const pick = ({ name, label, detail, population }: Row): Place => ({
      name,
      label,
      detail,
      population,
    });
    if (
      rows.length === 1 ||
      rows[0].population >= CLEAR_LEAD * rows[1].population
    )
      return { kind: "place", place: pick(rows[0]) };
    return {
      kind: "several",
      name: rows[0].name,
      places: rows.slice(0, SUGGESTIONS).map(pick),
    };
  }
  return { kind: "unknown" };
}
