/**
 * Made-up businesses and reviews in context.dev's parser shapes, for trying the app with no key (SAMPLE_DATA=true).
 * Every name, domain (.example), phone (555-01xx) and review is invented, from a fixed seed per search,
 * so the same search always shows the same results. It makes no network call.
 * The README GIFs use it (demo/README.md), so no real business's bad reviews are published. Say so wherever an image
 * of sample data is shared, such as a post.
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

/** Draws from `items` without repeats until all are used, then starts again in a new order. */
function deck<T>(random: () => number, items: T[]): () => T {
  let left: T[] = [];
  return () => {
    if (!left.length) {
      left = [...items];
      for (let i = left.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [left[i], left[j]] = [left[j], left[i]];
      }
    }
    return left.pop()!;
  };
}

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

/**
 * Invented review text. Each sentence in SENTENCES contains a phrase the built-in classifier files under its theme, and
 * only that theme. OPENERS, CLOSERS and NEUTRAL match no theme. Each praise sentence matches at least one compliment.
 * A business draws each pool without repeats (`deck`), so its quotes never read the same twice
 * (tests/sample-data.test.ts checks all of this).
 */
export const SENTENCES: Record<string, string[]> = {
  arrival: [
    "Took a day off for the appointment and the tech never showed.",
    "They gave me a four hour arrival window and missed it completely.",
    "Second appointment in a row where nobody came.",
    "I waited all morning and got a text at noon saying they couldn't make it.",
    "The technician showed up late and didn't even apologize.",
    "Booked the 8am slot and he arrived late, close to eleven.",
    "They were running late, then never turned up at all.",
    "We were stood up twice in one week.",
    "No one showed, and the office acted like it was my fault.",
    "Our appointment was at 9 and the crew arrived 3 hours late.",
    "Cancelled on me the morning of the job, after I had rearranged my whole day.",
    "They said someone would come between 1 and 5, and it was a no-show.",
    "I waited all afternoon at home for nothing.",
    "They didn't turn up, and the excuse was a scheduling mix-up.",
    "The tech never arrived and I had to find another company.",
    "Missed the time window by two hours without a heads up.",
    "I cleared my whole week for them and they never came.",
    "The crew was supposed to start Monday and didn't show up until Thursday.",
    "Hours late on day one, which set the tone.",
    "For the second visit, which they booked themselves, nobody came.",
    "We took the morning off and he never turned up.",
    "Got a message that they were running late, then silence until 6pm.",
    "They said they were 30 minutes away and then arrived 2 hours late.",
    "Waited all day with the dog shut in a room for nothing.",
    "The window was 8 to 12 and nobody showed until 3.",
    "He never showed and never explained why.",
    "We were left sitting at home for a crew that never came.",
    "They pushed our slot twice and then didn't come at all.",
    "Showed up late on the day of the inspection, which cost us.",
    "Booked a morning visit and the guy came late in the afternoon.",
  ],
  wait: [
    "We waited over an hour past our appointment time.",
    "Long wait at the front desk and nobody explained why.",
    "The wait time was 45 minutes for a 10 minute visit.",
    "Sat in the waiting room for most of my lunch break.",
    "They kept us waiting and nobody said why.",
    "A 40 minute wait even with a reservation.",
    "Slow service from the moment we sat down.",
    "The line was out the door and only one person was working.",
  ],
  delay: [
    "A two day job took weeks.",
    "Our bathroom has been torn apart for a month and it's still not done.",
    "They kept pushing the finish date and everything was delayed.",
    "Three weeks behind schedule and no end in sight.",
    "The project dragged on all summer.",
    "Took over 6 weeks for what they called a quick job.",
    "They missed the deadline they gave us twice.",
    "Half finished, then they moved on to other jobs and still haven't finished.",
    "Weeks later, the trim was still sitting in our garage.",
    "Started strong, then delays every single week.",
    "Took months to finish a small remodel.",
    "They never finished the last part of the job.",
    "They told us two weeks and it took three months.",
    "Took longer than any job we've hired out before.",
    "Every week a new excuse, and it's still not done.",
    "Months later, the last fixture still isn't in.",
    "The schedule they gave us meant nothing, with delays at every step.",
    "Started in March and they missed the deadline by six weeks.",
    "Not finished when they said, or the week after.",
    "Delayed three times before they even started.",
    "Took over 3 weeks to replace one fixture.",
  ],
  price: [
    "The final bill was almost double the quote.",
    "Overcharged for a twenty minute visit.",
    "There was an extra fee of $95 for the trip that nobody mentioned.",
    "Charged me $480 for a part that sells for $60 at the hardware store.",
    "Hidden fees everywhere on the invoice.",
    "The price changed once they were finished.",
    "Paid way more than the estimate and got no explanation.",
    "Complete rip off, get a second opinion before you pay them anything.",
    "They upcharged us for materials we supplied ourselves.",
    "It came to $350 more than we were told, and they acted surprised when we asked.",
    "Way overpriced for what it was.",
    "They quoted $200 and billed us $560.",
    "A surprise charge showed up on my card two days later.",
    "Price gouging, plain and simple.",
    "Ended up paying $900 for a job they priced at $400 on the phone.",
    "Overpriced compared to the two other companies we talked to.",
    "They charged us $150 just to look at it.",
    "An hourly rate that somehow became a four hour minimum felt like a ripoff.",
    "Billed us $220 for parts they never used.",
    "The invoice had an extra charge for disposal we never agreed to.",
    "Higher than quoted by almost half.",
    "We got a surprise bill a week after they left.",
  ],
  quote: [
    "Came out to look, took photos, and never sent the quote.",
    "Three weeks on and I'm still waiting for a quote.",
    "They said they'd email an estimate that day and I never got an estimate.",
    "Looked at the whole house and then never followed up.",
    "No follow up after the site visit, so I hired someone else.",
    "The guy wouldn't give a quote until we paid for a diagnostic visit.",
    "I asked twice for something in writing and they didn't follow up either time.",
    "Promised to send a quote by Friday and never sent a quote.",
    "Spent an hour with their estimator and got no estimate in the end.",
    "Still waiting on a quote for a small job they seemed keen on.",
    "Booked an estimate visit, he measured everything, and they did not follow up.",
    "Never received a quote, even after two reminder emails.",
    "Two visits to measure and I never got a quote.",
    "They never followed up after measuring.",
    "Asked for a written estimate and never received an estimate.",
    "They refused to give a quote over the phone or in person.",
    "No estimate, no call, nothing.",
    "Waiting for the quote they promised over two weeks ago.",
    "They could not do an estimate without a $75 fee.",
    "Never sent the estimate they said was coming.",
  ],
  unreachable: [
    "Left three voicemails and nobody got back to me.",
    "Their phone just rang and rang.",
    "I called them 4 times over two days with no response.",
    "Nobody answers the phone during business hours.",
    "Sent two emails and a message through their website and never heard back.",
    "They were great until the job started, then they ghosted me.",
    "The office never returned my calls after the deposit cleared.",
    "Impossible to reach anyone once the job started.",
    "Tried for a week to get someone on the phone with no callback.",
    "Their answering service took my number twice and they never called back.",
    "Emails ignored, and the voice mail box was full.",
    "They didn't return my call, so I gave up.",
    "Couldn't reach a single person for three days.",
    "Messaged them 5 times through the app and got nothing.",
    "I left two messages and never got a call.",
    "Once they had our money they were impossible to reach.",
    "Called on Monday, Wednesday and Friday, and nobody answered.",
    "No one answers, and the voicemail has been full for weeks.",
    "I texted them 3 times about a leak and never heard back.",
    "Their email bounced and they never answered the phone.",
    "Ghosted after the first visit.",
    "Could not reach anyone after the first day.",
  ],
  booking: [
    "They double booked my appointment and sent me home.",
    "They lost my booking and had no record of it.",
    "The booking system kept failing, so it was impossible to book online.",
    "They cancelled my appointment by text an hour before.",
    "Couldn't get an appointment for six weeks.",
    "They messed up my booking twice in a row.",
  ],
  cancel: [
    "They wouldn't let me cancel over the phone.",
    "I was charged twice after I left.",
    "Hard to cancel, they made me come in person.",
    "The cancellation fee was never mentioned when I signed up.",
    "The auto renew went through even though I had asked them to stop.",
    "Their billing department passed me around for weeks.",
  ],
  updates: [
    "We were kept in the dark for days.",
    "I had to chase them to find out what was happening.",
    "They never told us the schedule had changed.",
    "Nobody told us the part was on back order.",
    "Zero communication once they had our deposit.",
    "We were never updated on when they would be back.",
  ],
  notfixed: [
    "The leak came back a week later.",
    "Paid for the repair and it stopped working again within days.",
    "Same problem as before, two visits later.",
    "They didn't fix it, just took our money and left.",
    "This is the third time they've been out for the same issue.",
    "Still not working after they said it was done.",
    "Felt like a temporary fix to get out the door.",
    "It failed again the following weekend.",
    "They had to come back twice for something that should have taken one visit.",
    "They never fixed the actual cause.",
    "Two days after they left, the problem was back again.",
    "They couldn't fix it but still billed for the full hour.",
    "The noise is still there, so it was not fixed at all.",
    "Same leak, same spot, one month later.",
    "They said it was sorted, but it was still not fixed.",
    "The second repair failed again just like the first.",
    "Still leaking after two visits.",
    "They never addressed the problem, just the symptom.",
    "Unable to fix it, and they still wanted the full fee.",
    "We're back to square one with the same issue.",
    "It never worked right after they touched it.",
    "Their repair lasted four days before it stopped working again.",
  ],
  order: [
    "Wrong order and missing items again.",
    "The food was cold and they forgot the sides.",
    "Our order never made it to us.",
    "They got the wrong size twice.",
    "Half the bag was missing items.",
    "They forgot my drink and the sauce.",
  ],
  stock: [
    "The website said in stock but it was sold out.",
    "Always out of stock on the basics.",
    "They didn't have it even after I phoned ahead.",
    "Listed as available online, empty shelves in person.",
    "Sold out of the one thing I came for, again.",
    "Never in stock when I need it.",
  ],
  returns: [
    "They refused the return on a faulty item.",
    "They would not take it back, even unopened.",
    "Store credit only, even with the receipt.",
    "They wouldn't take it back after two days.",
    "The return policy is buried in the small print.",
    "They refused my return because the box was opened.",
  ],
  maintenance: [
    "Put in three maintenance requests and nothing happened.",
    "No hot water for a week.",
    "The maintenance is slow and work orders get lost.",
    "We had no heat for four days in January.",
    "The repair request has been open since spring.",
    "There's mold in the bathroom and it's been reported twice.",
  ],
  crowded: [
    "Way too crowded after work, with broken equipment everywhere.",
    "Classes are full every single time.",
    "Half the machines are out of order.",
    "So crowded you can't move between the racks.",
    "The equipment was broken for weeks.",
    "Always packed in the evenings.",
  ],
  quality: [
    "Sloppy work, and the patch on the wall looks awful.",
    "The most unprofessional crew we've dealt with.",
    "Poor workmanship that we paid someone else to redo.",
    "They damaged the floor and wouldn't admit it.",
    "Terrible job on the drywall.",
    "They misdiagnosed the problem and replaced the wrong part.",
    "Careless with our things, with scuff marks all down the hallway.",
    "Felt like they had no idea what they were doing.",
    "The whole job was subpar.",
    "The worst service I've had from a local company.",
    "They were incompetent and left the place worse than they found it.",
  ],
  rude: [
    "The owner was rude when I asked a simple question.",
    "Got an attitude the moment I asked about the bill.",
    "He hung up on me mid-sentence.",
    "Condescending, like I was stupid for asking.",
    "Very pushy and dismissive.",
    "The receptionist yelled at me over the phone.",
    "An arrogant tech who argued with everything I said.",
    "They were unfriendly from the moment they walked in.",
  ],
  offtopic: [
    "Parking nearby was a nightmare.",
    "Their van blocked our driveway for an hour.",
    "Not what I expected at all.",
    "Disappointing overall.",
    "I wanted to like them.",
    "Just not a good fit for us.",
  ],
};

/** The start of a bad review, before its complaint. */
export const OPENERS = [
  "We found them on Google and booked right away.",
  "Used them for the first time last month.",
  "A neighbor recommended this company.",
  "I really wanted this to work out.",
  "We had a small job at the house.",
  "That was our first and last time using them.",
  "Hired them for a job at our rental.",
  "We needed help fast.",
  "Their reviews looked good, so we gave them a try.",
  "Booked through their website.",
  "I don't usually leave reviews, but here we are.",
  "We've used a lot of local companies over the years.",
  "Moved into a new place and needed someone.",
  "This was for a property I manage.",
  "My parents used them for years, so I gave them a try.",
  "We were in a bit of a bind.",
  "Wanted to support a local business.",
  "Picked them because they had the most reviews.",
  "This was a simple job, or so I thought.",
  "Our usual company was booked up, so we tried these guys.",
  "I'll keep this short.",
  "Found them through a friend of a friend.",
  "We had just bought the house.",
  "Needed someone before the weekend.",
  "Got their name from a flyer on our door.",
  "Went with them over two other companies.",
  "Our landlord suggested them.",
];

/** The end of a bad review, after its complaint. */
export const CLOSERS = [
  "Would not recommend.",
  "Look elsewhere.",
  "Save yourself the headache.",
  "Not worth the stress.",
  "We won't be using them again.",
  "Really disappointed.",
  "Very frustrating.",
  "Do yourself a favor and keep looking.",
  "I expected much better.",
  "Lesson learned.",
  "Such a shame.",
  "Avoid.",
  "Buyer beware.",
  "Hope this saves someone else the trouble.",
  "I wish I had read the reviews first.",
  "Not impressed.",
  "Can't believe how this went.",
  "So much for supporting a local business.",
  "That's on me for not getting other options.",
  "Spend your money elsewhere.",
];

/** 3-star reviews. They are counted but not read. */
export const NEUTRAL = [
  "It was fine, nothing special.",
  "Okay overall.",
  "Got the job done eventually.",
  "Average. Some things good, some not.",
  "No complaints, no praise either.",
  "Decent enough.",
];

/** Good reviews, long enough to read for praise (lib/praise.ts). No names, like the real quotes shown. */
export const PRAISE_SENTENCES = [
  "They showed up right on time and fixed the problem in under an hour.",
  "Fair price, and they explained everything before starting.",
  "Very professional and friendly, and they cleaned up after themselves too.",
  "Same day service when we really needed it, and the work was excellent.",
  "They never tried to sell us anything extra and gave honest advice.",
  "The team kept us updated the whole time and did a great job overall.",
  "Arrived early, got straight to work and left everything clean.",
  "Called back quickly and fit us in the next morning.",
  "The tech walked me through what went wrong and how to avoid it next time.",
  "Reasonably priced and finished faster than we expected.",
  "Super polite crew who wore shoe covers the whole time.",
  "Quality work at a good price, which is rare these days.",
  "Answered all my questions without making me feel rushed.",
  "Our go-to company now, because they are trustworthy and thorough.",
  "Responded quickly to my message on a Sunday and came out Monday.",
  "Upfront pricing with no hidden fees and no pressure.",
  "He was knowledgeable and patient, and took the time to show me the fix.",
  "Excellent job on a tricky repair that two others turned down.",
  "Punctual, courteous and done in half the time I expected.",
  "Spotless when they left, and you could not tell anyone had been here.",
  "The quote matched the bill to the dollar, which felt very honest.",
  "Kept me informed by text from start to finish.",
  "Real attention to detail, down to sealing the edges.",
  "Helpful on the phone and just as helpful in person.",
  "Great value for the amount of work involved.",
  "Straightforward advice, and they told us what could wait.",
  "Within the window they gave us, and friendly from the first minute.",
  "Fixed the issue on the first visit after months of trouble.",
  "Respectful of our home, and very tidy.",
  "Communication was clear the whole way through.",
  "Got back to me quickly with a fair quote.",
  "High quality materials and a clean finish.",
];

/** Owners' replies to bad reviews, shown in the business page's "Owner replied" hover card. */
export const OWNER_REPLIES = [
  "We're sorry about the delay. Please call the office so we can make this right.",
  "Thank you for the feedback. We have shared this with our scheduling team.",
  "We apologize for the missed appointment. That is not the standard we hold ourselves to.",
  "We can't find this job in our system. Please reach out with your invoice number.",
  "Sorry to hear this. Our manager would like to talk with you directly.",
  "We tried to reach you twice after this. Please give us another chance to fix it.",
  "This is not how we want any customer to feel. We have refunded the trip fee.",
  "Thanks for letting us know. We have added more technicians on weekends.",
  "We understand your frustration. A supervisor will follow up this week.",
  "We're sorry for the wait. We were very busy that week, and we should have kept you informed.",
  "Please contact our office directly so we can look into what happened.",
  "We appreciate the honest review and are going over this with the crew.",
];

/** What a happy customer adds after the praise. */
export const PRAISE_CLOSERS = [
  "Highly recommend.",
  "Will use them again.",
  "Five stars from us.",
  "Our new go-to.",
  "Thank you!",
  "Already told our neighbors.",
  "Glad we found them.",
  "",
  "",
  "",
];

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
  // Each pool is drawn without repeats, so one business's reviews never read the same twice.
  const decks = new Map<string, () => string>();
  const sentence = (theme: string) => {
    const id = SENTENCES[theme] ? theme : "offtopic";
    if (!decks.has(id)) decks.set(id, deck(random, SENTENCES[id]));
    return decks.get(id)!();
  };
  const opener = deck(random, OPENERS);
  const closer = deck(random, CLOSERS);
  const neutral = deck(random, NEUTRAL);
  const praise = deck(random, PRAISE_SENTENCES);
  const praiseCloser = deck(random, PRAISE_CLOSERS);
  const reply = deck(random, OWNER_REPLIES);
  const badText = (first: string) => {
    const parts = [sentence(first)];
    if (random() < 0.3) parts.unshift(opener());
    // A review that names two complaints shows under both, so few do: more would read as the same review twice.
    if (random() < 0.12) {
      const others = [...themeIds, "rude", "offtopic"].filter((t) => t !== first);
      parts.push(sentence(pick(random, others)));
    }
    if (random() < 0.3) parts.push(closer());
    return parts.join(" ");
  };
  const goodText = () =>
    [praise(), random() < 0.3 ? praise() : "", praiseCloser()].filter(Boolean).join(" ");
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
    const day = Math.floor(daysAgo);
    return {
      rating,
      date: `${Math.max(1, Math.round(day / 30))} months ago`,
      isoDate: new Date(now - day * DAY).toISOString(),
      snippet: bad ? badText(first) : rating === 3 ? neutral() : goodText(),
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
        ? { response: { date: "a week ago", snippet: reply() } }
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
