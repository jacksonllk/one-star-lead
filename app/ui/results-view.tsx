"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { refreshSearch } from "@/app/actions";
import { ago, percent, shortDate } from "@/lib/format";
import { pitchTheme } from "@/lib/pitch";
import { allowedNames } from "@/lib/names";
import { quotesForTheme } from "@/lib/quotes";
import type { SearchResult } from "@/lib/search";
import {
  complaintCount,
  marketStats,
  parsePeriod,
  periodLabel,
  pendingBusinesses,
  rankForPeriod,
  type LeadStats,
  type Period,
  type RankedLead,
} from "@/lib/stats";
import type { BusinessType } from "@/lib/themes";
import type { Business, SkipReason } from "@/lib/types";
import { HoverCard } from "./hover-card";
import { InfoTip } from "./info-tip";
import { LocalTime } from "./local-time";
import { PageBar } from "./nav";
import { SoftLink } from "./soft-link";
import { TrendBadge } from "./trend-badge";
import { PeriodSelect } from "./period-select";
import { MIX_COLORS, MixBar } from "./review-mix";
import { card, chip, hover, link, text } from "./styles";

type Props = {
  result: SearchResult;
  type: BusinessType;
  /** When the page was rendered, so the server and the browser count periods from the same moment. */
  nowIso: string;
  defaultPeriod: number;
  reviewsPulled: number;
  sample: boolean;
  minReviews: number;
  maxReviews: number;
  /** Indexes of the businesses being read right now. Other unread ones wait their turn. */
  reading: number[];
  /** The search's name, for the top bar. */
  title: string;
};

/**
 * Table columns follow the table's own width (container queries), not the window's: the sidebar can be open, collapsed
 * or widened. Below 36rem each business is a two-line card. From 36rem: business, reviews and top complaint, the
 * columns that decide a lead. Rating joins at 48rem, owner replies at 56rem. Every cell is one line and truncates.
 */
const GRID =
  "@xl:grid-cols-[1.5rem_minmax(0,1.1fr)_11.5rem_minmax(0,1fr)_1rem] @3xl:grid-cols-[1.5rem_minmax(0,1fr)_7.5rem_11.5rem_minmax(0,1fr)_1rem] @4xl:grid-cols-[1.5rem_minmax(0,1fr)_7.5rem_12rem_minmax(0,1fr)_5rem_1rem]";

/** Reads and writes the period and complaint in the page address, so a bookmark or a shared link keeps them. */
export function useListParams(defaultPeriod: number) {
  const params = useSearchParams();
  const pathname = usePathname();
  const period = parsePeriod(params.get("period"), defaultPeriod);
  const complaint = params.get("complaint");
  const set = (next: { period?: Period; complaint?: string | null }) => {
    const q = new URLSearchParams(params.toString());
    if (next.period !== undefined) q.set("period", String(next.period));
    if (next.complaint !== undefined) {
      if (next.complaint) q.set("complaint", next.complaint);
      else q.delete("complaint");
    }
    // In the browser only: the page already holds every review, so nothing needs the server.
    window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
  };
  const query = params.toString();
  return { period, complaint, set, query: query ? `?${query}` : "" };
}

/** Why a business is not shown, as a plain line: "1 has closed", "2 have fewer than 30 reviews". */
function skipLine(
  reason: SkipReason,
  n: number,
  minReviews: number,
  maxReviews: number,
): string {
  const one = n === 1;
  switch (reason) {
    case "closed":
      return `${n} ${one ? "has" : "have"} closed`;
    case "other_country":
      return `${n} ${one ? "is" : "are"} in another country with the same city name`;
    case "same_website":
      return `${n} ${one ? "is a second listing" : "are second listings"} of a business already shown`;
    case "too_few_reviews":
      return `${n} ${one ? "has" : "have"} fewer than ${minReviews} reviews`;
    case "too_many_reviews":
      return `${n} ${one ? "has" : "have"} over ${maxReviews.toLocaleString("en-US")} reviews, likely a chain`;
  }
}

export function ResultsView({
  result,
  type,
  nowIso,
  defaultPeriod,
  reviewsPulled,
  sample,
  minReviews,
  maxReviews,
  reading,
  title,
}: Props) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const {
    period,
    complaint: rawComplaint,
    set,
    query,
  } = useListParams(defaultPeriod);
  // Set by the search form when a new wording found the businesses of this saved search.
  const sameAs = useSearchParams().get("same");
  const allRanked = useMemo(
    () => rankForPeriod(result.leads, type, now, period),
    [result, type, now, period],
  );
  const market = useMemo(
    () =>
      marketStats(
        allRanked,
        type,
        allowedNames([
          result.city,
          ...result.leads.map((l) => l.business.name),
        ]),
      ),
    [allRanked, type, result],
  );
  // A complaint from an old link that this period no longer has is ignored.
  const complaint =
    rawComplaint && market.themes.some((t) => t.id === rawComplaint)
      ? rawComplaint
      : null;
  const ranked = useMemo(
    () =>
      complaint
        ? rankForPeriod(result.leads, type, now, period, complaint)
        : allRanked,
    [complaint, allRanked, result, type, now, period],
  );
  const chosen = market.themes.find((t) => t.id === complaint) ?? null;
  const base = usePathname();
  const label = periodLabel(period);
  const top = market.themes[0];
  const notShown = result.skipped.length + result.failed.length;
  // Businesses whose reviews are still being read. They join the ranked list as they arrive. The ones being read
  // now come first, then the rest in the order they will be read (fewest reviews first).
  const pending = pendingBusinesses(result).sort(
    (a, b) =>
      Number(reading.includes(b.index)) - Number(reading.includes(a.index)) ||
      a.business.reviewCount - b.business.reviewCount,
  );
  const done = result.kept.length - pending.length;
  const firstRead = pending.length > 0 && result.leads.length === 0;
  const skipCounts = new Map<SkipReason, number>();
  for (const s of result.skipped)
    skipCounts.set(s.reason, (skipCounts.get(s.reason) ?? 0) + 1);

  return (
    <>
      <PageBar crumbs={[{ label: title }]} />
      <div className="mx-auto w-full max-w-[1200px] px-(--gutter) pt-3 pb-10">
        <header>
          <h1 className={text.title}>
            {capitalize(result.business)} in {result.city}
            {!firstRead && `: ${percent(market.badShare)} of reviews were bad`}
          </h1>
          {firstRead ? (
            <p className={`${text.body} mt-2`}>
              Found {result.kept.length} businesses. Reading their reviews now.
            </p>
          ) : (
            <p className={`${text.body} mt-2`}>
              <b className={text.strong}>
                {market.reviews.toLocaleString("en-US")}
              </b>{" "}
              reviews in the last {label}.
              {top && (
                <>
                  {" "}
                  The top complaint is{" "}
                  <b className={text.strong}>{top.short.toLowerCase()}</b>.
                </>
              )}
              {market.bad > 0 && (
                <>
                  {" "}
                  Owners replied to{" "}
                  <b className={text.strong}>
                    {percent(market.ownerReplyShare)}
                  </b>{" "}
                  of bad reviews.
                </>
              )}
            </p>
          )}
          <p
            className={`${text.meta} mt-2 flex flex-wrap items-center gap-x-1.5`}
          >
            <span aria-live="polite">
              {pending.length > 0
                ? `Reading reviews: ${done} of ${result.kept.length} businesses`
                : `${result.leads.length} businesses shown`}
              {notShown > 0 && `, ${notShown} not shown`}
            </span>
            {notShown > 0 && (
              <InfoTip label="Why some businesses are not shown" width={260}>
                <p className="font-semibold text-ink">Not shown</p>
                <ul className="space-y-0.5">
                  {[...skipCounts].map(([reason, n]) => (
                    <li key={reason}>
                      {skipLine(reason, n, minReviews, maxReviews)}
                    </li>
                  ))}
                  {result.failed.length > 0 && (
                    <li>{result.failed.length} could not be read</li>
                  )}
                </ul>
              </InfoTip>
            )}
            <span aria-hidden>·</span>
            <RefreshLine result={result} />
            {sample && (
              <>
                <span aria-hidden>·</span>
                <span>Made-up sample data</span>
              </>
            )}
          </p>
          {sameAs && (
            <p className="text-small mt-1 text-muted">
              &ldquo;{sameAs}&rdquo; found the same businesses as this search,
              so your saved results opened.
            </p>
          )}
          {pending.length > 0 && (
            <div
              role="progressbar"
              aria-label="Businesses read"
              aria-valuemin={0}
              aria-valuemax={result.kept.length}
              aria-valuenow={done}
              className="mt-2 h-1 w-full max-w-64 overflow-hidden rounded-full bg-rule"
            >
              <div
                className="h-full rounded-full bg-ink transition-[width] duration-500"
                style={{ width: `${(done / result.kept.length) * 100}%` }}
              />
            </div>
          )}
          {!result.listed && (
            <p className={`${text.meta} mt-1`}>
              “{result.business}” has no complaint list of its own yet, so
              common complaints are used.
            </p>
          )}
        </header>

        <section className={`@container mt-6 overflow-hidden ${card}`}>
          {/* The period heads the table: it decides every number in it. The complaint filter is its own row under it. */}
          <div className="border-b border-rule bg-panel px-4 py-2.5">
            <PeriodSelect value={period} onChange={(p) => set({ period: p })} />
          </div>
          {market.themes.length > 0 && (
            <div
              role="group"
              aria-label="Filter by complaint"
              className="ui-scroll-x relative flex min-w-0 items-center gap-1.5 overflow-x-auto border-b border-rule px-4 py-3 @xl:flex-wrap @xl:overflow-visible"
            >
              <button
                type="button"
                aria-pressed={!complaint}
                onClick={() => set({ complaint: null })}
                className={chip(!complaint)}
              >
                All complaints
              </button>
              {market.themes.map((t) => (
                <HoverCard
                  key={t.id}
                  width={280}
                  className="shrink-0"
                  card={
                    <DetailCard title={t.name}>
                      <p>
                        In {percent(t.share)} of bad reviews, last {label}.
                      </p>
                      {t.example && <p className="text-muted">“{t.example}”</p>}
                    </DetailCard>
                  }
                >
                  <button
                    type="button"
                    aria-pressed={complaint === t.id}
                    onClick={() =>
                      set({ complaint: complaint === t.id ? null : t.id })
                    }
                    className={chip(complaint === t.id)}
                  >
                    {t.short}
                    <span className="figures font-normal text-muted">
                      {percent(t.share)}
                    </span>
                  </button>
                </HoverCard>
              ))}
            </div>
          )}

          {ranked.length === 0 && pending.length === 0 ? (
            <p className={`${text.body} px-4 py-10`}>
              No businesses to show for this search. Try a nearby city or a
              different kind of business.
            </p>
          ) : (
            <>
              <div
                className={`${text.head} hidden items-center gap-4 border-b border-rule px-4 py-2 @xl:grid ${GRID}`}
              >
                <span className="figures">#</span>
                <span>Business</span>
                <span className="hidden truncate @3xl:block">
                  Recent rating
                </span>
                <span className="flex min-w-0 items-center gap-1">
                  <span className="truncate">Reviews</span>
                  <InfoTip label="What the reviews bar shows" width={250}>
                    <p className="font-semibold text-ink">
                      Reviews in the last {label}
                    </p>
                    <ul className="space-y-1">
                      <li className="flex items-center gap-2">
                        <Swatch color={MIX_COLORS.good} /> Good, 4 or 5 stars
                      </li>
                      <li className="flex items-center gap-2">
                        <Swatch color={MIX_COLORS.neutral} /> OK, 3 stars
                      </li>
                      <li className="flex items-center gap-2">
                        <Swatch color={MIX_COLORS.bad} /> Bad, 1 or 2 stars
                      </li>
                    </ul>
                    <p>The number is how many were bad.</p>
                  </InfoTip>
                </span>
                <span className="truncate">
                  {chosen ? chosen.short : "Top complaint"}
                </span>
                <span className="hidden truncate text-right @4xl:block">
                  Replied
                </span>
                <span />
              </div>
              <ol>
                {ranked.map((r, i) => (
                  <Row
                    key={r.lead.index}
                    position={i + 1}
                    ranked={r}
                    type={type}
                    href={`${base}/${r.lead.index}${query}`}
                    label={label}
                    now={now}
                    complaint={chosen}
                    reviewsPulled={reviewsPulled}
                    city={result.city}
                  />
                ))}
                {pending.map((k) => (
                  <PendingRow
                    key={k.index}
                    business={k.business}
                    active={reading.includes(k.index)}
                    reviews={Math.min(k.business.reviewCount, reviewsPulled)}
                  />
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </>
  );
}

/**
 * When the search ran, and Refresh: a new business list and every business read again with fresh reviews. It costs
 * credits, so it runs only when pressed. The name and pin stay.
 */
function RefreshLine({ result }: { result: SearchResult }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>
        Searched <LocalTime iso={result.createdAt} />
      </span>
      <span aria-hidden>·</span>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const answer = await refreshSearch(result.business, result.city);
          if (answer.error) setError(answer.error);
          else router.refresh();
          setBusy(false);
        }}
        className={`${link} inline-flex items-center gap-1 disabled:cursor-default disabled:no-underline`}
      >
        {busy && <span className="ui-spinner" aria-hidden />}
        {busy ? "Refreshing…" : "Refresh"}
      </button>
      {error && <span className="text-warn">{error}</span>}
    </span>
  );
}

/**
 * A business whose reviews are not read yet. The 2 being read now show a spinner and how many reviews they are reading,
 * so a slow busy business explains itself. The rest say they are in line. The progress bar above counts businesses.
 */
function PendingRow({
  business: b,
  active,
  reviews,
}: {
  business: Business;
  active: boolean;
  reviews: number;
}) {
  const status = active ? (
    <span className="flex min-w-0 items-center gap-2 text-copy">
      <span className="ui-spinner shrink-0" aria-hidden />
      <span className="truncate">
        Reading {reviews.toLocaleString("en-US")} reviews…
      </span>
    </span>
  ) : (
    <span className="truncate text-muted">In line</span>
  );
  return (
    <li className="border-b border-rule px-4 last:border-b-0" aria-busy="true">
      <div
        className={`hidden min-h-14 items-center gap-4 py-2 @xl:grid ${GRID}`}
      >
        <span className="figures text-small text-muted">–</span>
        <span className="min-w-0">
          <span className="text-body block truncate font-semibold text-copy">
            {b.name}
          </span>
          <span className={`${text.meta} figures block truncate`}>
            {b.rating !== null && `${b.rating.toFixed(1)}★ · `}
            {b.reviewCount.toLocaleString("en-US")} Google reviews
          </span>
        </span>
        <span className="hidden @3xl:block" />
        <span className="text-small min-w-0">{status}</span>
        <span />
        <span className="hidden @4xl:block" />
        <span />
      </div>
      <div className="py-3 @xl:hidden">
        <span className="text-body block truncate font-semibold text-copy">
          {b.name}
        </span>
        <span className="text-small mt-1 block">{status}</span>
      </div>
    </li>
  );
}

/** The one layout for detail cards: a title, then lines of detail, quotes muted. */
export function DetailCard({
  title,
  children,
}: {
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="text-small space-y-1.5 text-copy">
      <p className="font-semibold text-ink">{title}</p>
      {children}
    </div>
  );
}

export function PartialMark() {
  return (
    <span
      aria-label="Partial period"
      className="inline-block w-3 shrink-0 text-center font-semibold text-warn"
    >
      ◔
    </span>
  );
}

/** A change of 0.3 stars or more is one that matters: the UI base TrendBadge colours it red or green. Smaller changes stay grey. */
export const FALL = -0.3;

/** The change from the all-time rating to the period's, on the ratings as shown, so 4.2 to 2.7 reads as 1.5. */
export function ratingDelta(
  allTime: number | null,
  recent: number | null,
): number | null {
  if (allTime === null || recent === null) return null;
  return (
    Math.round((Number(recent.toFixed(1)) - Number(allTime.toFixed(1))) * 10) /
    10
  );
}

/** The change in words, for screen readers: "down 1.5 from the 4.2 all-time rating". */
export function trendWords(
  delta: number | null,
  allTime: number | null,
): string {
  if (delta === null || allTime === null) return "";
  if (delta === 0) return `same as the ${allTime.toFixed(1)} all-time rating`;
  return `${delta < 0 ? "down" : "up"} ${Math.abs(delta).toFixed(1)} from the ${allTime.toFixed(1)} all-time rating`;
}

/**
 * The period's average rating, then how far it moved from the all-time rating: "2.7★ ▼ 1.5". The all-time rating sits
 * under the business name, where Google shows it. Red for a drop of 0.3 stars or more, green for a rise of as much.
 * The arrow says the direction too, so colour is never the only cue.
 */
export function RatingTrend({
  allTime,
  recent,
}: {
  allTime: number | null;
  recent: number | null;
}) {
  if (recent === null)
    return <span className="text-body text-muted">No reviews</span>;
  return (
    <span className="figures text-body flex items-center gap-1.5 whitespace-nowrap">
      <span className="font-semibold text-ink">{recent.toFixed(1)}★</span>
      <TrendBadge
        delta={ratingDelta(allTime, recent)}
        threshold={-FALL}
        describe={trendWords(ratingDelta(allTime, recent), allTime)}
      />
    </span>
  );
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="inline-block size-2.5 shrink-0 rounded-[2px]"
      style={{ background: color }}
    />
  );
}

/** The detail card for a review mix: the counts behind the bar, the latest bad review, and the coverage when partial. */
export function MixCard({
  stats,
  label,
  now,
  reviewsPulled,
}: {
  stats: LeadStats;
  label: string;
  now: Date;
  reviewsPulled: number;
}) {
  return (
    <DetailCard
      title={`${stats.total} ${stats.total === 1 ? "review" : "reviews"} in the last ${label}`}
    >
      <MixBar
        good={stats.good}
        neutral={stats.neutral}
        bad={stats.bad}
        className="w-full"
      />
      <ul className="space-y-0.5">
        <li className="flex items-center gap-2">
          <Swatch color={MIX_COLORS.good} /> {stats.good} good
        </li>
        <li className="flex items-center gap-2">
          <Swatch color={MIX_COLORS.neutral} /> {stats.neutral} OK
        </li>
        <li className="flex items-center gap-2 font-semibold text-ink">
          <Swatch color={MIX_COLORS.bad} /> {stats.bad} bad (
          {percent(stats.badShare)})
        </li>
      </ul>
      {stats.latestBad && (
        <p className="text-muted">
          Latest bad review {ago(stats.latestBad, now)}.
        </p>
      )}
      {stats.partial && stats.coverageStart && (
        <p className="text-muted">
          <PartialMark /> Only reviews since {shortDate(stats.coverageStart)}{" "}
          were read: this business gets more than {reviewsPulled} reviews in{" "}
          {label}.
        </p>
      )}
    </DetailCard>
  );
}

function topFor(
  stats: LeadStats,
  type: BusinessType,
  complaint: { id: string; name: string; short: string } | null,
) {
  if (complaint)
    return {
      name: complaint.name,
      short: complaint.short,
      count: complaintCount(stats, complaint.id),
    };
  const p = pitchTheme(stats.themes, type);
  if (p) return { name: p.theme.name, short: p.theme.short, count: p.count };
  const any = stats.themes.themes.find((t) => t.count > 0);
  return any ? { name: any.name, short: any.short, count: any.count } : null;
}

function Row({
  position,
  ranked,
  type,
  href,
  label,
  now,
  complaint,
  reviewsPulled,
  city,
}: {
  position: number;
  ranked: RankedLead;
  type: BusinessType;
  href: string;
  label: string;
  now: Date;
  complaint: { id: string; name: string; short: string } | null;
  reviewsPulled: number;
  city: string;
}) {
  const { lead, stats } = ranked;
  const b = lead.business;
  const top = topFor(stats, type, complaint);
  const withText = stats.badWithText.length;
  const quotes = top
    ? quotesForTheme(
        stats.badWithText,
        lead.labels,
        lead.evidence,
        top.name,
        allowedNames([b.name, city]),
      )
    : [];
  const hasTop = stats.enough && top !== null && top.count > 0;
  const complaintText = !stats.enough
    ? "Not enough bad reviews"
    : hasTop
      ? top!.short
      : complaint
        ? "Not mentioned"
        : "No common complaint";

  const delta = ratingDelta(b.rating, stats.rating);
  const ratingCell = (
    <HoverCard
      width={260}
      className="max-w-full min-w-0"
      card={
        <DetailCard
          title={
            delta === null || delta === 0
              ? "Rating"
              : delta < 0
                ? "Recent reviews are worse"
                : "Recent reviews are better"
          }
        >
          {stats.rating !== null && (
            <p>
              {stats.rating.toFixed(1)}★ on average across the {stats.total}{" "}
              reviews from the last {label}.
            </p>
          )}
          <p>
            {b.rating?.toFixed(1) ?? "–"}★ all time, across{" "}
            {b.reviewCount.toLocaleString("en-US")} reviews.
          </p>
        </DetailCard>
      }
    >
      <RatingTrend allTime={b.rating} recent={stats.rating} />
    </HoverCard>
  );

  const reviewsCell = (
    <HoverCard
      width={250}
      className="max-w-full min-w-0"
      card={
        <MixCard
          stats={stats}
          label={label}
          now={now}
          reviewsPulled={reviewsPulled}
        />
      }
    >
      <span className="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
        <MixBar
          good={stats.good}
          neutral={stats.neutral}
          bad={stats.bad}
          className="w-14 shrink-0 @4xl:w-16"
        />
        <span className="figures text-body truncate">
          <span className="font-semibold text-ink">{stats.bad} bad</span>
          <span className="text-muted"> · {percent(stats.badShare)}</span>
        </span>
        {stats.partial && <PartialMark />}
      </span>
    </HoverCard>
  );

  const complaintCell = hasTop ? (
    <HoverCard
      width={300}
      className="max-w-full min-w-0"
      card={
        <DetailCard title={top!.name}>
          <p>
            In {top!.count} of {withText} bad reviews, last {label}.
          </p>
          {quotes.map((q) => (
            <p key={q} className="text-muted">
              “{q}”
            </p>
          ))}
        </DetailCard>
      }
    >
      <span className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
        <span className="text-body truncate text-ink">{top!.short}</span>
        <span className="figures text-small shrink-0 text-muted">
          {top!.count} of {withText}
        </span>
      </span>
    </HoverCard>
  ) : (
    <span className="text-body block truncate text-muted">{complaintText}</span>
  );

  const repliedCell =
    stats.bad > 0 ? (
      <HoverCard
        width={240}
        className="max-w-full min-w-0"
        card={
          <DetailCard title="Owner replies">
            <p>
              Replied to {stats.ownerReplied} of {stats.bad} bad reviews, last{" "}
              {label}.
            </p>
          </DetailCard>
        }
      >
        <span className="figures text-body whitespace-nowrap text-copy">
          {stats.ownerReplied} of {stats.bad}
        </span>
      </HoverCard>
    ) : (
      <span className="text-body text-muted">–</span>
    );

  return (
    <li className="border-b border-rule last:border-b-0">
      <SoftLink href={href} className={`block px-4 ${hover}`}>
        {/* Wide enough for columns. */}
        <div
          className={`hidden min-h-14 items-center gap-4 py-2 @xl:grid ${GRID}`}
        >
          <span className="figures text-small text-muted">{position}</span>
          <span className="min-w-0">
            <span className="text-body block truncate font-semibold text-ink">
              {b.name}
            </span>
            <span className={`${text.meta} figures block truncate`}>
              {b.rating !== null && `${b.rating.toFixed(1)}★ · `}
              {b.reviewCount.toLocaleString("en-US")} Google reviews
            </span>
          </span>
          <span className="hidden min-w-0 @3xl:block">{ratingCell}</span>
          <span className="min-w-0">{reviewsCell}</span>
          <span className="min-w-0">{complaintCell}</span>
          <span className="hidden min-w-0 justify-end @4xl:flex">
            {repliedCell}
          </span>
          <Chevron />
        </div>
        {/* Narrow: a two-line card. */}
        <div className="py-3 @xl:hidden">
          <div className="flex items-baseline gap-2">
            <span className="figures text-small text-muted">{position}</span>
            <span className="text-body min-w-0 flex-1 truncate font-semibold text-ink">
              {b.name}
            </span>
            <span className="shrink-0">{ratingCell}</span>
          </div>
          <div className="mt-2 flex items-center gap-2.5 pl-5">
            <MixBar
              good={stats.good}
              neutral={stats.neutral}
              bad={stats.bad}
              className="min-w-0 flex-1"
            />
            <span className="figures text-small shrink-0">
              <span className="font-semibold text-ink">{stats.bad} bad</span>
              <span className="text-muted"> · {percent(stats.badShare)}</span>
            </span>
            {stats.partial && <PartialMark />}
          </div>
          <div className="text-small mt-1 flex items-baseline justify-between gap-3 pl-5">
            <span className="min-w-0 truncate text-copy">
              {complaintText}
              {hasTop && (
                <span className="text-muted">
                  {" "}
                  · {top!.count} of {withText}
                </span>
              )}
            </span>
            <Chevron />
          </div>
        </div>
      </SoftLink>
    </li>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Chevron() {
  return (
    <svg
      className="shrink-0 justify-self-end text-muted"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
