import Link from "next/link";
import { Suspense } from "react";
import { resultsPath } from "@/lib/links";
import { sampleDataOn } from "@/lib/sample-data";
import { Footer } from "./ui/footer";
import { Brand } from "./ui/nav";
import { visibleEntries } from "@/lib/recent";
import { loadSearches } from "./ui/shell";
import { RatingTrend } from "./ui/results-view";
import { MixBar } from "./ui/review-mix";
import { SearchForm } from "./ui/search-form";
import { AccountStatus } from "./ui/account";
import { signInOn } from "@/lib/context-sign-in";
import { button, chip, text } from "./ui/styles";

/** Ready examples. Each opens its saved results page, which offers to run the search when nothing is saved yet. */
const EXAMPLES = [
  { business: "roofers", city: "Denver, CO" },
  { business: "gyms", city: "Leeds, UK" },
  { business: "electricians", city: "Perth, Australia" },
];

/** Made-up rows for the preview of a results page. Not real businesses. */
const PREVIEW = [
  {
    name: "Maple Lane Roofer",
    allTime: 4.2,
    recent: 2.7,
    good: 22,
    neutral: 3,
    bad: 54,
    share: "55%",
    complaint: "Missed arrivals",
    of: "34 of 54",
  },
  {
    name: "Metro Roofer",
    allTime: 4.8,
    recent: 3.1,
    good: 31,
    neutral: 2,
    bad: 32,
    share: "47%",
    complaint: "Unanswered calls",
    of: "17 of 32",
  },
  {
    name: "Fairway Roofer",
    allTime: 4.7,
    recent: 3.7,
    good: 40,
    neutral: 3,
    bad: 21,
    share: "33%",
    complaint: "Slow work",
    of: "17 of 21",
  },
];

const STEPS = [
  {
    title: "Search a trade and a city",
    body: "The app reads the newest reviews of up to 20 local businesses.",
  },
  {
    title: "See what goes wrong",
    body: "Bad reviews are grouped into complaints, such as missed arrivals or slow work.",
  },
  {
    title: "Send a pitch that fixes it",
    body: "Each business gets a ready email and text message. Nothing is sent for you.",
  },
];

/**
 * ui-check: no-sidebar (the marketing home never shows the app sidebar, so window breakpoints are right here).
 *
 * The home page, laid out like firecrawl.dev's (Jackson, 24 Nov): a framed column with faint side rules, a large centred
 * headline with the key words in the "bad" red, the search bar, a preview of a results page, and three
 * numbered steps in bordered cells. The headline is the one size outside the six-size scale.
 *
 * The home page is the marketing page and never shows the app's sidebar (Jackson, 24 Nov). It leads into the app: the
 * search bar, the ready examples, and for a visitor who has searched before, "Your searches" in the top bar, which
 * opens their latest search with the sidebar.
 */
/**
 * The search form, filled from `?business=&city=` when a visitor comes back from signing in to search. Filling it runs
 * nothing: the search still waits for a click.
 */
async function HomeSearch({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : undefined);
  return <SearchForm business={one(params.business)} city={one(params.city)} />;
}

export default function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-rule">
        <div className="mx-auto flex h-16 w-full max-w-[1040px] items-center justify-between gap-3 px-(--gutter) md:border-x md:border-rule">
          <Brand large />
          <div className="flex items-center gap-3">
            <Suspense fallback={null}>
              <YourSearches />
            </Suspense>
            {/* Sign-in mode: Sign in with context.dev, or the visitor's credits and Sign out. */}
            {signInOn() && <AccountStatus place="bar" />}
          </div>
        </div>
      </header>
      <Landing searchParams={searchParams} />
      <Footer />
    </div>
  );
}

/** Back into the app for a returning visitor: their latest search. Nothing for a first-time visitor. */
async function YourSearches() {
  const { pinned, others } = visibleEntries(await loadSearches());
  const latest = [...pinned, ...others].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )[0];
  if (!latest) return null;
  return (
    <Link
      href={resultsPath(latest.business, latest.city)}
      className={button.secondarySm}
    >
      <span className="btn-label">Your searches</span>
    </Link>
  );
}

function Landing({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="@container mx-auto flex w-full max-w-[1040px] flex-1 flex-col md:border-x md:border-rule">
      <section className="flex flex-col items-center px-(--gutter) pt-14 pb-14 text-center sm:pt-20">
        {/* ui-check-ignore: the marketing hero headline is the one size above the scale (ui-base.md, Type hierarchy) */}
        <h1 className="max-w-[760px] text-[clamp(2rem,1.25rem+2.8vw,3.25rem)] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-ink">
          Find local businesses with{" "}
          <span className="text-[#c8372d]">unhappy customers</span>
        </h1>
        <p className={`${text.body} mt-4 max-w-[460px] text-balance`}>
          See what their bad reviews say and get a ready-to-send pitch for each
          one.
        </p>

        <div className="mt-9 w-full max-w-[680px] text-left">
          <Suspense fallback={<SearchForm />}>
            <HomeSearch searchParams={searchParams} />
          </Suspense>
        </div>
        <ChipRow label="Try" items={EXAMPLES} />
        {sampleDataOn() && (
          <p className={`${text.meta} mt-4`}>
            This copy runs on made-up sample data, so no key is needed.
          </p>
        )}
      </section>

      <Preview />

      <ol className="grid border-t border-rule @2xl:grid-cols-3">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            className="border-rule px-6 py-7 not-last:border-b @2xl:not-last:border-r @2xl:not-last:border-b-0"
          >
            <p className="text-small font-mono text-muted">
              [ {String(i + 1).padStart(2, "0")} /{" "}
              {String(STEPS.length).padStart(2, "0")} ]
            </p>
            <p className={`${text.card} mt-3`}>{s.title}</p>
            <p className={`${text.body} mt-1`}>{s.body}</p>
          </li>
        ))}
      </ol>
    </main>
  );
}

/** A centred row of ready searches with a label in front. */
function ChipRow({
  label,
  items,
}: {
  label: string;
  items: { business: string; city: string }[];
}) {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
      <span className={`${text.meta} mr-1`}>{label}</span>
      {items.map((e) => (
        <Link
          key={`${e.business}|${e.city}`}
          href={resultsPath(e.business, e.city)}
          className={chip(false)}
        >
          {e.business} in {e.city}
        </Link>
      ))}
    </div>
  );
}

/** A still picture of a results page: what a search returns, before anyone runs one. */
function Preview() {
  return (
    <section
      aria-label="What a search returns"
      className="border-t border-rule bg-panel px-(--gutter) py-10"
    >
      <div className="mx-auto max-w-[760px] overflow-hidden rounded-[10px] border border-rule bg-white shadow-[0_12px_32px_rgba(16,24,40,0.08)]">
        <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-2.5">
          <span className="text-small font-mono text-muted">[ PREVIEW ]</span>
          <span className={`${text.meta} truncate`}>
            Roofers in Denver, CO · last 6 months · made-up data
          </span>
        </div>
        <ol aria-hidden>
          {PREVIEW.map((r, i) => (
            <li
              key={r.name}
              className="flex items-center gap-4 border-b border-rule px-4 py-3 last:border-b-0"
            >
              <span className="figures text-small w-3 text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="text-body block truncate font-semibold text-ink">
                  {r.name}
                </span>
                <span className={`${text.meta} block truncate @xl:hidden`}>
                  {r.complaint} · {r.of}
                </span>
              </span>
              <span className="hidden w-24 @lg:block">
                <RatingTrend allTime={r.allTime} recent={r.recent} />
              </span>
              <span className="figures text-body hidden w-36 items-center gap-2 @md:flex">
                <MixBar
                  good={r.good}
                  neutral={r.neutral}
                  bad={r.bad}
                  className="w-12 shrink-0"
                />
                <span className="font-semibold text-ink">{r.bad} bad</span>
              </span>
              <span className="text-body hidden w-40 truncate text-copy @xl:block">
                {r.complaint}{" "}
                <span className="text-small text-muted">{r.of}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
