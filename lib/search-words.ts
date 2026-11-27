/**
 * Search words as keys, so wording that means the same search finds the same saved result. No server code here:
 * the recent-searches list in the browser uses it too.
 */

/** US state names and their codes, so "Austin, Texas" and "Austin, TX" find the same saved search. */
const US_STATES: Record<string, string> = {
  alabama: "al", alaska: "ak", arizona: "az", arkansas: "ar", california: "ca", colorado: "co", connecticut: "ct",
  delaware: "de", "district of columbia": "dc", florida: "fl", georgia: "ga", hawaii: "hi", idaho: "id", illinois: "il",
  indiana: "in", iowa: "ia", kansas: "ks", kentucky: "ky", louisiana: "la", maine: "me", maryland: "md",
  massachusetts: "ma", michigan: "mi", minnesota: "mn", mississippi: "ms", missouri: "mo", montana: "mt",
  nebraska: "ne", nevada: "nv", "new hampshire": "nh", "new jersey": "nj", "new mexico": "nm", "new york": "ny",
  "north carolina": "nc", "north dakota": "nd", ohio: "oh", oklahoma: "ok", oregon: "or", pennsylvania: "pa",
  "rhode island": "ri", "south carolina": "sc", "south dakota": "sd", tennessee: "tn", texas: "tx", utah: "ut",
  vermont: "vt", virginia: "va", washington: "wa", "west virginia": "wv", wisconsin: "wi", wyoming: "wy",
};

/** Lower-case words with punctuation removed: "Austin,TX" and "austin, tx" both give "austin tx". */
const plainWords = (s: string) =>
  s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

/** One word in the singular, by its ending: "plumbers" to "plumber", "companies" to "company". "glass" stays. */
const singular = (w: string) =>
  w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 3 && /[^su]s$/.test(w) ? w.slice(0, -1) : w;

/** The business words as a key: plain and singular, so "Plumbers" and "plumber" match. */
export function businessWords(business: string): string {
  return plainWords(business).split(" ").map(singular).join(" ");
}

/** The city as a key: plain words, with a US state name after the last comma turned into its code. */
export function cityWords(city: string): string {
  const parts = city.split(",");
  const last = plainWords(parts.at(-1) ?? "");
  if (parts.length > 1 && US_STATES[last]) parts[parts.length - 1] = US_STATES[last];
  return plainWords(parts.join(" "));
}

/** True when two typed searches mean the same search. */
export function sameSearch(a: { business: string; city: string }, b: { business: string; city: string }): boolean {
  return businessWords(a.business) === businessWords(b.business) && cityWords(a.city) === cityWords(b.city);
}
