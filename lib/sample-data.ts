/**
 * Made-up businesses and reviews in context.dev's parser shapes, for trying the app with no key (SAMPLE_DATA=true).
 * Every name, domain (.example), phone (555-01xx) and review is invented, from a fixed seed per search,
 * so the same search always shows the same results. It makes no network call.
 * Never use sample data for screenshots, the README or posts: those come from a real run.
 */
import type { WebScrapeParams } from "context.dev/resources";
import type { ScrapeApi } from "./context";
import { businessWord } from "./share-view";
import { businessTypeFor } from "./themes";

export function sampleDataOn(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.SAMPLE_DATA === "true";
}

/** A small seeded random number generator (mulberry32), so sample results never change between runs. */
function seeded(text: string): () => number {
  let seed = 0;
  for (const ch of text) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(random: () => number, items: T[]) =>
  items[Math.floor(random() * items.length)];

const PREFIXES = [
  "Northside",
  "Lakeview",
  "Harbor",
  "Brightwater",
  "Cedar Street",
  "Oak and Ember",
  "Fairway",
  "Metro",
  "Riverbend",
  "Stonegate",
  "Summit",
  "Maple Lane",
  "Ironwood",
  "Bluebird",
  "Granite",
  "Willow",
  "Copper",
  "Pinecrest",
  "Redwood",
  "Silverline",
];
const AREAS = ["", "West", "East", "South"];

/**
 * Businesses in a made-up search, like a real Maps search that returns well over 20 (160 to 187 for plumbers in Austin).
 * Names repeat the prefixes with an area: "Northside West Plumbers".
 */
export const SAMPLE_BUSINESSES = 48;
const sampleName = (i: number) =>
  [PREFIXES[i % PREFIXES.length], AREAS[Math.floor(i / PREFIXES.length)]]
    .filter(Boolean)
    .join(" ");

/** Invented review sentences for each theme in themes.json. Each one contains a phrase the built-in classifier knows. */
/** Made-up good reviews long enough to read for praise (lib/praise.ts). No names, like the real quotes shown. */
const PRAISE_SENTENCES = [
  "They showed up right on time and fixed the problem in under an hour.",
  "Fair price and they explained everything before starting the work.",
  "Very professional and friendly, and they cleaned up after themselves too.",
  "Same day service when we really needed it, and the work was excellent.",
  "Honest about what needed fixing and never tried to upsell us anything.",
  "The team kept us updated the whole time and did a great job overall.",
];

const SENTENCES: Record<string, string[]> = {
  arrival: [
    "They were a no-show twice and nobody called.",
    "The technician showed up 3 hours late with no warning.",
    "We waited all day for a visit that never happened.",
  ],
  wait: [
    "We waited over an hour past our appointment time.",
    "Long wait at the front desk and nobody explained why.",
    "The wait time was 45 minutes for a 10 minute visit.",
  ],
  delay: [
    "The job took weeks longer than they promised.",
    "Still not done after two months.",
    "Everything was delayed and they kept moving the date.",
  ],
  price: [
    "The bill was double the quote and full of hidden fees.",
    "Overcharged for a simple job.",
    "They charged us $200 more than the estimate.",
  ],
  quote: [
    "Asked for a quote twice and they never sent the quote.",
    "They never sent an estimate after the site visit.",
    "Still waiting for a quote three weeks later.",
  ],
  unreachable: [
    "Left three voicemails and they never called back.",
    "Nobody answers the phone, ever.",
    "I called them 5 times this week with no response.",
  ],
  booking: [
    "They double booked my appointment and sent me home.",
    "They lost my booking and had no record of it.",
    "Impossible to book online, the booking system kept failing.",
  ],
  cancel: [
    "Impossible to cancel my membership and they kept charging me.",
    "I was charged twice after cancelling.",
    "Hard to cancel, they made me come in person.",
  ],
  updates: [
    "No updates for days, we were kept in the dark.",
    "Had to keep calling to find out what was happening.",
    "Poor communication from start to finish.",
  ],
  notfixed: [
    "The same problem came back a week later.",
    "They didn't fix it and had to come back twice.",
    "Still broken after the second visit.",
  ],
  order: [
    "Wrong order and missing items again.",
    "The food was cold and they forgot the sides.",
    "Our delivery never arrived and nobody refunded it.",
  ],
  stock: [
    "The website said in stock but it was sold out.",
    "Always out of stock on the basics.",
    "They didn't have it even after I called ahead.",
  ],
  returns: [
    "They refused a refund on a faulty item.",
    "Still waiting for my refund after a month.",
    "Store credit only, even with the receipt.",
  ],
  maintenance: [
    "Put in three maintenance requests and nothing happened.",
    "No hot water for a week and nobody came.",
    "Maintenance is slow and the work orders get lost.",
  ],
  crowded: [
    "Way too crowded after work, broken equipment everywhere.",
    "Classes are full every single time.",
    "Half the machines are out of order.",
  ],
  quality: [
    "Sloppy work overall.",
    "Very unprofessional from start to finish.",
  ],
  rude: [
    "The manager was rude and dismissive.",
    "Staff had an attitude the whole time.",
  ],
  offtopic: [
    "Parking nearby was a nightmare.",
    "Their van blocked the street all morning.",
    "Not my style, to be honest.",
  ],
};

const DAY = 86_400_000;

function searchResults(query: string) {
  const [typed, city = "Sampleton"] = query.split(" in ");
  const word = businessWord(typed);
  const random = seeded(query.toLowerCase());
  return Array.from({ length: SAMPLE_BUSINESSES }, (_, i) => {
    const prefix = sampleName(i);
    const id = `ChIJsample${i}${Math.floor(random() * 1e6)}`;
    const domain = `${prefix.toLowerCase().replace(/[^a-z]+/g, "")}-${word.toLowerCase().replace(/[^a-z]+/g, "")}.example`;
    // Two tiny businesses and two chain-sized ones (outside the starting range unless it changes), one with 12 reviews
    // (inside it), and one busy one whose newest reviews do not reach back 2 years.
    const reviews =
      i === 5
        ? 12
        : i === 9 || i === 31
          ? 9200 - i * 100
          : i === 25 || i === 40
            ? 4 + (i % 5)
            : i === 11
              ? 2400
              : 40 + Math.floor(random() * 700);
    return {
      place_id: id,
      name: `${prefix} ${word}`,
      rating: Math.round((4 + random() * 0.9) * 10) / 10,
      number_of_reviews: reviews,
      // One branch shares a website with the first result, so the Skipped line has a duplicate to show.
      website:
        i === 7
          ? `https://www.${PREFIXES[0].toLowerCase()}-${word.toLowerCase().replace(/[^a-z]+/g, "")}.example/branch`
          : `https://www.${domain}/`,
      google_maps_url: `https://www.google.com/maps/place/?q=place_id:${id}`,
      // Like real results, the reviews link carries the search words, so the reviews pull knows the business type.
      google_reviews_url: `https://search.google.com/local/reviews?placeid=${id}&q=${encodeURIComponent(query)}&n=${reviews}`,
      google_phone: `+1 555-01${String(i).padStart(2, "0")}`,
      address: `${100 + i} Sample Street, ${city}`,
      country: "US",
      open_status: i === 3 ? "PERMANENTLY_CLOSED" : null,
    };
  });
}

/**
 * The newest reviews of one made-up business, as `sort: "newest"` returns them.
 * Reviews arrive at the business's own pace (its total over about 5 years), so a quiet business's 100 newest reviews
 * reach back years and a busy one's only weeks. Some businesses got worse in the last 6 months, so trends show.
 */
function reviewsFor(
  placeUrl: string,
  limit: number,
  typed: string,
  total: number,
) {
  const random = seeded(placeUrl);
  const { type } = businessTypeFor(typed);
  const themeIds = type.themes.map((t) => t.id);
  // Each business has a main complaint, so the top complaint differs across the list.
  const main = pick(random, themeIds);
  const badBefore = 0.04 + random() * 0.14;
  const worse = random() < 0.5;
  const badLately = worse
    ? Math.min(0.6, badBefore * (1.8 + random() * 2))
    : badBefore;
  const perDay = Math.max(total, 1) / (5 * 365);
  const now = Date.now();
  let daysAgo = random() * 3;
  return Array.from({ length: Math.min(limit, total) }, (_, i) => {
    daysAgo += -Math.log(1 - random()) / perDay;
    const badShare = daysAgo < 183 ? badLately : badBefore;
    const roll = random();
    const rating =
      roll < badShare
        ? random() < 0.7
          ? 1
          : 2
        : roll < badShare + 0.06
          ? 3
          : random() < 0.25
            ? 4
            : 5;
    const bad = rating <= 2;
    const first =
      random() < 0.55
        ? main
        : pick(random, [...themeIds, "quality", "rude", "offtopic"]);
    const parts = [pick(random, SENTENCES[first] ?? SENTENCES.offtopic)];
    if (random() < 0.4)
      parts.push(
        pick(
          random,
          SENTENCES[pick(random, [...themeIds, "rude", "offtopic"])] ??
            SENTENCES.offtopic,
        ),
      );
    const day = Math.floor(daysAgo);
    return {
      rating,
      date: `${Math.max(1, Math.round(day / 30))} months ago`,
      isoDate: new Date(now - day * DAY).toISOString(),
      snippet: bad
        ? parts.join(" ")
        : rating === 3
          ? "It was fine, nothing special."
          : random() < 0.3
            ? "Great service, would use again."
            : pick(random, PRAISE_SENTENCES),
      likes: 0,
      user: {
        name: "Sample Reviewer",
        thumbnail: null,
        link: null,
        reviews: 1,
        photos: 0,
        isLocalGuide: false,
      },
      ...(bad && random() < 0.25
        ? { response: { date: "a week ago", snippet: "Sorry to hear this." } }
        : {}),
      link: null,
      id: `sample-${i}`,
      language: "en",
      details: {},
    };
  });
}

/**
 * Made-up answers in context.dev's shapes. With `realisticWait`, each reviews answer waits about as long as a real one
 * would (1 to 4 seconds, more for busier businesses), so the loading states show when trying the app. Tests leave it off.
 */
export function createSampleApi({ realisticWait = false } = {}): ScrapeApi {
  return {
    async scrape(body: WebScrapeParams) {
      const params = body.parseParams as
        { parser?: string; limit?: number } | undefined;
      if (params?.parser === "google-maps") {
        const query = decodeURIComponent(
          body.url.split("/maps/search/")[1]?.replace(/\/$/, "") ?? "",
        ).replace(/\+/g, " ");
        return {
          parsed: { success: true, data: { results: searchResults(query) } },
        };
      }
      if (params?.parser === "google-maps-reviews") {
        const url = new URL(body.url);
        const typed = (url.searchParams.get("q") ?? "").split(" in ")[0];
        const total = Number(url.searchParams.get("n") ?? 100);
        if (realisticWait) {
          const ms = 1000 + Math.min(total, params.limit ?? 100) * 3;
          await new Promise((r) => setTimeout(r, Math.min(ms, 4000)));
        }
        return {
          parsed: {
            success: true,
            data: {
              reviews: reviewsFor(body.url, params.limit ?? 100, typed, total),
            },
          },
        };
      }
      return {
        parsed: {
          success: false,
          data: null,
          error_code: "NOT_SUPPORTED",
          message: "Sample data covers Maps only.",
        },
      };
    },
  };
}
