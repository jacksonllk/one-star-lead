"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { refreshSearch } from "@/app/actions";
import {
  formatRange,
  inRange,
  nextToRead,
  parseRange,
  type ReviewRange,
} from "@/lib/range";
import { ago, percent, shortDate } from "@/lib/format";
import { mapsLink } from "@/lib/links";
import {
  businessesPerComplaint,
  csvFileName,
  exportedLeads,
  leadRows,
  toCsv,
} from "@/lib/export";
import { searchBrief } from "@/lib/brief";
import {
  compareLead,
  complaintQuotes,
  focusComplaint,
  reviewsAbout,
} from "@/lib/compare";
import { copyText } from "./copy-button";
import { allowedNames } from "@/lib/names";
import { quotesWithMatch } from "@/lib/quotes";
import { Marked } from "./marked";
import type { SearchResult } from "@/lib/search";
import { topComplaint } from "@/lib/pitch";
import {
  complaintCount,
  marketStats,
  parsePeriod,
  periodLabel,
  periodsFor,
  PERIODS,
  handledIndexes,
  pendingBusinesses,
  rankForPeriod,
  type LeadStats,
  type Period,
  type RankedLead,
} from "@/lib/stats";
import type { BusinessType } from "@/lib/themes";
import type { Business } from "@/lib/types";
import { HoverCard } from "./hover-card";
import { InfoTip } from "./info-tip";
import { LocalTime } from "./local-time";
import { PageBar } from "./nav";
import { SoftLink } from "./soft-link";
import { TrendBadge } from "./trend-badge";
import { PeriodSelect } from "./period-select";
import { readMore } from "./reading";
import { MIX_COLORS, MixBar } from "./review-mix";
import { button, card, chip, hover, link, text } from "./styles";

type Props = {
  result: SearchResult;
  type: BusinessType;
  /** When the page was rendered, so the server and the browser count periods from the same moment. */
  nowIso: string;
  defaultPeriod: number;
  reviewsPulled: number;
  limited: boolean;
  sample: boolean;
  /** The review range the page starts with, from settings. The page address can change it. */
  minReviews: number;
  maxReviews: number;
  /** Businesses read per "Read the next". */
  readBatch: number;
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

/**
 * Reads and writes the period, complaint and review range in the page address, so a bookmark or a shared link keeps
 * them. The range is left out of the address while it is the starting one.
 */
export function useListParams(
  defaultPeriod: number,
  defaultRange: ReviewRange = { min: 0, max: null },
  periods: readonly Period[] = PERIODS,
) {
  const params = useSearchParams();
  const pathname = usePathname();
  const period = parsePeriod(params.get("period"), defaultPeriod, periods);
  const complaint = params.get("complaint");
  const range = parseRange(params.get("reviews"), defaultRange);
  const set = (next: {
    period?: Period;
    complaint?: string | null;
    range?: ReviewRange;
  }) => {
    const q = new URLSearchParams(params.toString());
    if (next.period !== undefined) q.set("period", String(next.period));
    if (next.complaint !== undefined) {
      if (next.complaint) q.set("complaint", next.complaint);
      else q.delete("complaint");
    }
    if (next.range !== undefined) {
      if (formatRange(next.range) === formatRange(defaultRange))
        q.delete("reviews");
      else q.set("reviews", formatRange(next.range));
    }
    // In the browser only: the page already holds every review, so nothing needs the server.
    window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
  };
  const query = params.toString();
  return { period, complaint, range, set, query: query ? `?${query}` : "" };
}

export function ResultsView({
  result,
  type,
  nowIso,
  defaultPeriod,
  reviewsPulled,
  limited,
  sample,
  minReviews,
  maxReviews,
  readBatch,
  reading,
  title,
}: Props) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const startRange = useMemo(
    () => ({ min: minReviews, max: maxReviews }),
    [minReviews, maxReviews],
  );
  const {
    period,
    complaint: rawComplaint,
    range,
    set,
    query,
  } = useListParams(defaultPeriod, startRange, periodsFor(limited));
  // Set by the search form when a new wording found the businesses of this saved search.
  const sameAs = useSearchParams().get("same");
  // Every number and row on the page follows the review range, so the summary describes the list under it.
  const leads = useMemo(
    () => result.leads.filter((l) => inRange(l.business.reviewCount, range)),
    [result, range],
  );
  const allRanked = useMemo(
    () => rankForPeriod(leads, type, now, period),
    [leads, type, now, period],
  );
  // Business and city name words a quote may contain (lib/names.ts).
  const names = useMemo(
    () =>
      allowedNames([result.city, ...result.leads.map((l) => l.business.name)]),
    [result],
  );
  const market = useMemo(
    () => marketStats(allRanked, type, names),
    [allRanked, type, names],
  );
  // How many checked businesses have each complaint: the chip cards say it, and the export repeats it per row.
  const perComplaint = useMemo(
    () => businessesPerComplaint(allRanked),
    [allRanked],
  );
  // A complaint from an old link that this period no longer has is ignored.
  const complaint =
    rawComplaint && market.themes.some((t) => t.id === rawComplaint)
      ? rawComplaint
      : null;
  const rankedAll = useMemo(
    () =>
      complaint
        ? rankForPeriod(leads, type, now, period, complaint)
        : allRanked,
    [complaint, allRanked, leads, type, now, period],
  );
  // A business with no bad reviews in the period is not a lead: there is no complaint to write about. It gets one line
  // at the end of the list instead of a row and a business page.
  const ranked = rankedAll.filter((r) => r.stats.bad > 0);
  const clean = rankedAll.filter((r) => r.stats.bad === 0);
  const chosen = market.themes.find((t) => t.id === complaint) ?? null;
  const base = usePathname();
  const label = periodLabel(period);
  // The businesses the export holds: with a complaint chosen, those whose bad reviews mention it (lib/export.ts).
  const exportCount = exportedLeads(allRanked, complaint).length;
  const exportCsv = () => {
    const rows = leadRows({
      ranked: allRanked,
      search: `${capitalize(result.business)} in ${result.city}`,
      checkedOn: result.createdAt,
      complaint,
      label,
      allowed: names,
    });
    const url = URL.createObjectURL(
      new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFileName(
      result.business,
      result.city,
      chosen?.short ?? null,
      new Date(),
    );
    a.click();
    URL.revokeObjectURL(url);
  };
  // "Copy for AI": the same leads and facts as one Markdown brief, for ChatGPT, Claude or any AI tool (lib/brief.ts).
  const [copiedBrief, setCopiedBrief] = useState(false);
  const copyBrief = async () => {
    const search = `${capitalize(result.business)} in ${result.city}`;
    const brief = searchBrief({
      search,
      label,
      checkedOn: result.createdAt,
      reviews: market.reviews,
      badShare: market.badShare,
      complaints: market.themes,
      chosen: chosen?.short ?? null,
      leads: exportedLeads(allRanked, complaint).map((target) => {
        const cmp = compareLead(target, allRanked, complaint);
        // Each lead leads with the same complaint as its business page (focusComplaint).
        const name = focusComplaint(cmp, complaint)?.fact.name;
        return {
          business: target.lead.business,
          search,
          label,
          cmp,
          chosen: complaint,
          checkedOn: result.createdAt,
          quotes: name
            ? complaintQuotes(
                target.lead,
                reviewsAbout(target, name),
                name,
                names,
                3,
              )
            : [],
        };
      }),
    });
    if (await copyText(brief)) {
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2000);
    }
  };
  const top = market.themes[0];
  // Businesses whose reviews are still being read. They join the ranked list as they arrive. The ones being read
  // now come first, then the rest in the order they will be read (fewest reviews first).
  const pendingAll = pendingBusinesses(result);
  const pending = pendingAll
    .filter((k) => inRange(k.business.reviewCount, range))
    .sort(
      (a, b) =>
        Number(reading.includes(b.index)) - Number(reading.includes(a.index)) ||
        a.business.reviewCount - b.business.reviewCount,
    );
  // Progress counts the businesses asked for, whatever the range shows now.
  const asked = result.wanted?.length ?? result.kept.length;
  const done = asked - pendingAll.length;
  const firstRead = pendingAll.length > 0 && result.leads.length === 0;
  const keptInRange = result.kept.filter((k) =>
    inRange(k.business.reviewCount, range),
  ).length;
  // Businesses in the range whose reviews are checked: read or failed, not still in line.
  const doneIds = new Set([
    ...result.leads.map((l) => l.index),
    ...result.failed,
  ]);
  const checkedInRange = result.kept.filter(
    (k) => doneIds.has(k.index) && inRange(k.business.reviewCount, range),
  ).length;
  // Businesses in the range that no one asked to read yet. Searches saved before 27 Nov kept only 20, so none.
  const unread = result.wanted
    ? nextToRead(result.kept, handledIndexes(result), range, Infinity).length
    : 0;

  return (
    <>
      <PageBar crumbs={[{ label: title }]} />
      <div className="mx-auto w-full max-w-[1200px] px-(--gutter) pt-3 pb-10">
        <header>
          {/* The title and the page's one action: the export, at the top right at any width. */}
          <div className="flex items-start gap-4">
            <h1 className={`${text.title} min-w-0 flex-1`}>
              {capitalize(result.business)} in {result.city}
              {!firstRead &&
                `: ${percent(market.badShare)} of reviews were bad`}
            </h1>
            {!firstRead && (
              <div className="mt-1 flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={exportCount === 0}
                  onClick={copyBrief}
                  className={button.secondarySm}
                >
                  <span className="btn-label">
                    {copiedBrief ? "Copied" : "Copy for AI"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={exportCount === 0}
                  onClick={exportCsv}
                  className={button.primarySm}
                >
                  <span className="btn-label">Export as CSV</span>
                </button>
              </div>
            )}
          </div>
          {firstRead ? (
            <p className={`${text.body} mt-2`}>
              Found {result.kept.length} businesses. Checking the reviews of the
              first {asked} now.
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
          {/* When it ran and Refresh, then the demo's limit. Progress shows only while businesses are being checked. */}
          <p
            className={`${text.meta} mt-2 flex flex-wrap items-center gap-x-1.5`}
          >
            {pendingAll.length > 0 && (
              <>
                <span aria-live="polite">
                  Checking reviews: {done} of {asked} businesses
                </span>
                <span aria-hidden>·</span>
              </>
            )}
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
          {pendingAll.length > 0 && (
            <div
              role="progressbar"
              aria-label="Businesses checked"
              aria-valuemin={0}
              aria-valuemax={asked}
              aria-valuenow={done}
              className="mt-2 h-1 w-full overflow-hidden rounded-full bg-rule"
            >
              <div
                className="h-full rounded-full bg-ink transition-[width] duration-500"
                style={{ width: `${(done / asked) * 100}%` }}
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
          {/* The table's top row: the review range on the left, the period on the right. Both decide every number in it. The complaint filter is its own row under it. */}
          <div className="flex items-start gap-4 border-b border-rule bg-panel px-4 py-2.5">
            {/* The sentence wraps in the space left, so the period stays at the top right at any width. */}
            <div className="min-w-0 flex-1">
              <RangeBoxes
                range={range}
                onChange={(r) => set({ range: r })}
                matching={keptInRange}
                total={result.kept.length}
              />
            </div>
            <span className="shrink-0">
              <PeriodSelect
                periods={periodsFor(limited)}
                value={period}
                onChange={(p) => set({ period: p })}
                small
              />
            </span>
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
                      <p className="figures">
                        In {perComplaint.get(t.id) ?? 0} of the{" "}
                        {allRanked.length} businesses checked.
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

          {ranked.length === 0 && pending.length === 0 && clean.length === 0 ? (
            <p className={`${text.body} px-4 py-10`}>
              {result.kept.length === 0
                ? "No businesses to show for this search. Try a nearby city or a different kind of business."
                : keptInRange === 0
                  ? "No business in this search has a review count in this range. Widen the range above."
                  : "No business in this range has been checked yet."}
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
                    href={`${base}/${r.lead.index}${query}`}
                    label={label}
                    now={now}
                    complaint={chosen}
                    reviewsPulled={reviewsPulled}
                    limited={limited}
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
              {clean.length > 0 && (
                <CleanSection
                  businesses={clean.map((r) => r.lead.business)}
                  label={label}
                />
              )}
            </>
          )}
          <CheckMoreRow
            result={result}
            range={range}
            unchecked={unread}
            checked={checkedInRange}
            inRange={keptInRange}
            batch={readBatch}
            checking={pending.length > 0}
          />
        </section>
      </div>
    </>
  );
}

/**
 * The review range: two number boxes. Typing changes the list at once, with no new search, because the page already
 * holds every business the search found. An empty minimum is 0 and an empty maximum is no limit. A maximum below the
 * minimum is not applied until it is fixed.
 */
function RangeBoxes({
  range,
  onChange,
  matching,
  total,
}: {
  range: ReviewRange;
  onChange: (range: ReviewRange) => void;
  matching: number;
  total: number;
}) {
  const [min, setMin] = useState(String(range.min));
  const [max, setMax] = useState(range.max === null ? "" : String(range.max));
  const apply = (nextMin: string, nextMax: string) => {
    const lo = nextMin.trim() === "" ? 0 : Number(nextMin);
    const hi = nextMax.trim() === "" ? null : Number(nextMax);
    if (!Number.isInteger(lo) || lo < 0) return;
    if (hi !== null && (!Number.isInteger(hi) || hi < lo)) return;
    onChange({ min: lo, max: hi });
  };
  const box =
    "ui-field figures text-small h-7 w-16 rounded-[6px] px-2 text-ink outline-none";
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 7);
  return (
    <div
      role="group"
      aria-labelledby="review-range"
      className="text-small flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted"
    >
      <span id="review-range">Show businesses with</span>
      <input
        aria-label="Fewest Google reviews"
        inputMode="numeric"
        value={min}
        onChange={(e) => {
          const v = digits(e.target.value);
          setMin(v);
          apply(v, max);
        }}
        placeholder="0"
        className={box}
      />
      <span>to</span>
      <input
        aria-label="Most Google reviews"
        inputMode="numeric"
        value={max}
        onChange={(e) => {
          const v = digits(e.target.value);
          setMax(v);
          apply(min, v);
        }}
        placeholder="No limit"
        className={box}
      />
      <span>Google reviews</span>
      <span className="figures">
        · {matching} of {total} match
      </span>
    </div>
  );
}

/**
 * Businesses read with no bad reviews in the period. They are not leads, so they sit in one closed row at the end of
 * the table, with no business page. Opened, each shows its stars, review count and a Google Maps link. They still count
 * in the numbers above, so the comparisons stay fair.
 */
function CleanSection({
  businesses,
  label,
}: {
  businesses: Business[];
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const n = businesses.length;
  return (
    <div className="border-t border-rule">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`${text.meta} flex min-h-11 w-full items-center gap-2 px-4 text-left ${hover}`}
      >
        <span
          className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
        >
          <Chevron />
        </span>
        {n} {n === 1 ? "business" : "businesses"} had no bad reviews in the last{" "}
        {label}
      </button>
      {open && (
        <ul>
          {businesses.map((b) => (
            <li
              key={b.placeId}
              className="flex min-h-12 items-center gap-4 border-t border-rule py-2 pr-4 pl-10"
            >
              <span className="min-w-0 flex-1">
                <span className="text-body block truncate font-semibold text-copy">
                  {b.name}
                </span>
                <span className={`${text.meta} figures block truncate`}>
                  {b.rating !== null && `${b.rating.toFixed(1)}★ · `}
                  {b.reviewCount.toLocaleString("en-US")} Google reviews
                </span>
              </span>
              <a
                href={mapsLink(b)}
                target="_blank"
                rel="noreferrer"
                className={`${link} text-small shrink-0`}
              >
                Google Maps
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The table's last row: how many businesses in the range are checked so far, with a slim bar, and on the right the
 * button that checks the next batch. Checking costs credits, so it runs only when pressed, never on scroll.
 */
function CheckMoreRow({
  result,
  range,
  unchecked,
  checked,
  inRange,
  batch,
  checking,
}: {
  result: SearchResult;
  range: ReviewRange;
  unchecked: number;
  checked: number;
  inRange: number;
  batch: number;
  checking: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!result.wanted)
    return (
      <div className={`${text.meta} border-t border-rule bg-panel px-4 py-3`}>
        This search was saved before the app kept every business it finds.
        Refresh it to find more.
      </div>
    );
  if (inRange === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-rule bg-panel px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className={`${text.body} figures`}>
          {unchecked === 0 && !checking ? (
            <>
              Checked all{" "}
              <b className={text.strong}>{inRange.toLocaleString("en-US")}</b>{" "}
              businesses in this range.
            </>
          ) : (
            <>
              Checked{" "}
              <b className={text.strong}>{checked.toLocaleString("en-US")}</b>{" "}
              of {inRange.toLocaleString("en-US")} businesses in this range.
            </>
          )}
        </p>
        <span
          aria-hidden
          className="mt-1.5 block h-1 w-full max-w-80 overflow-hidden rounded-full bg-rule"
        >
          <span
            className="block h-full rounded-full bg-ink transition-[width] duration-500"
            style={{ width: `${(checked / inRange) * 100}%` }}
          />
        </span>
        {error && <p className="text-small mt-1 text-warn">{error}</p>}
      </div>
      {unchecked > 0 && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            const answer = await readMore(result, range);
            if ("error" in answer) setError(answer.error);
            setBusy(false);
          }}
          className={`${button.secondary} gap-2 disabled:cursor-default`}
        >
          {busy && <span className="ui-spinner" aria-hidden />}
          Check {Math.min(batch, unchecked)} more
        </button>
      )}
    </div>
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
          // The sign-in ended: straight to context.dev, which returns to this page.
          if (answer.signIn) return window.location.assign(answer.signIn);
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
        Checking {reviews.toLocaleString("en-US")} reviews…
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

/**
 * Why a busy business's rating and percentages cover less than the period, with the dates they do cover. On the sign-in
 * demo it also says what a self-hosted copy reads instead. Nothing when every review in the period was read.
 */
export function CoverageNote({
  stats,
  limited,
  reviewsPulled,
}: {
  stats: LeadStats;
  limited: boolean;
  reviewsPulled: number;
}) {
  // The demo's shorter reads are explained in the README, not on screen (Jackson, 28 Nov).
  if (limited || !stats.partial || !stats.coverageStart) return null;
  const since = shortDate(stats.coverageStart);
  const limit = reviewsPulled.toLocaleString("en-US");
  return (
    <>
      The app reads this business&apos;s {limit} newest reviews, from {since}{" "}
      onward.
    </>
  );
}

/**
 * Beside a business's review numbers when they cover less than the period. A small grey ⓘ, the app's sign for "there
 * is an explanation": the cell's own hover card says what was read (CoverageNote).
 */
export function PartialMark({ tone = "muted" }: { tone?: "muted" | "warn" }) {
  return (
    <svg
      role="img"
      aria-label="Fewer reviews checked"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className={`shrink-0 ${tone === "warn" ? "text-warn" : "text-muted"}`}
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 11v5M12 7.5v.01" />
    </svg>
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
  limited,
}: {
  stats: LeadStats;
  label: string;
  now: Date;
  reviewsPulled: number;
  limited: boolean;
}) {
  return (
    <DetailCard
      title={
        stats.partial && stats.coverageStart
          ? `${stats.total} ${stats.total === 1 ? "review" : "reviews"} since ${shortDate(stats.coverageStart)}`
          : `${stats.total} ${stats.total === 1 ? "review" : "reviews"} in the last ${label}`
      }
    >
      <MixBar
        good={stats.good}
        neutral={stats.neutral}
        bad={stats.rateBad}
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
          <Swatch color={MIX_COLORS.bad} /> {stats.rateBad} bad (
          {percent(stats.badShare)})
        </li>
      </ul>
      {stats.latestBad && (
        <p className="text-muted">
          Latest bad review {ago(stats.latestBad, now)}.
        </p>
      )}
      {stats.partial && stats.coverageStart && !limited && (
        <p className="text-muted">
          <CoverageNote
            stats={stats}
            limited={limited}
            reviewsPulled={reviewsPulled}
          />
        </p>
      )}
    </DetailCard>
  );
}

function Row({
  position,
  ranked,
  href,
  label,
  now,
  complaint,
  reviewsPulled,
  limited,
  city,
}: {
  position: number;
  ranked: RankedLead;
  href: string;
  label: string;
  now: Date;
  complaint: { id: string; name: string; short: string } | null;
  reviewsPulled: number;
  limited: boolean;
  city: string;
}) {
  const { lead: lead_, stats } = ranked;
  const b = lead_.business;
  const withText = stats.badWithText.length;
  const allowed = allowedNames([b.name, city]);
  // With a complaint filter on, the column shows that complaint. Otherwise the top complaint, when one clearly leads.
  const lead = complaint
    ? { kind: "filter" as const, count: complaintCount(stats, complaint.id) }
    : topComplaint(stats.themes.themes);
  const tiePick =
    lead?.kind === "tie"
      ? (lead.themes.find((x) => x.pitch) ?? lead.themes[0])
      : null;
  const tiedWith =
    lead?.kind === "tie" ? lead.themes.filter((x) => x !== tiePick) : [];
  const shown =
    complaint && lead?.kind === "filter" && lead.count > 0
      ? { name: complaint.name, short: complaint.short, count: lead.count }
      : lead?.kind === "one"
        ? lead.theme
        : tiePick;
  const quotes = shown
    ? quotesWithMatch(
        stats.badWithText,
        lead_.labels,
        lead_.evidence,
        shown.name,
        allowed,
      )
    : [];
  const tone = stats.enough ? "text-ink" : "text-muted";
  // The same complaint as one line, for the phone card.
  const complaintLine = shown
    ? `${shown.short} · ${shown.count} of ${withText}`
    : stats.bad === 0
      ? "No bad reviews"
      : complaint && lead?.kind === "filter"
        ? "Not mentioned"
        : "No common complaint";
  const tooFew = !stats.enough && (
    <p className="text-muted">
      Only {stats.bad} bad {stats.bad === 1 ? "review" : "reviews"} in the last{" "}
      {label}, so not enough for an honest pitch.
    </p>
  );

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
          limited={limited}
        />
      }
    >
      <span className="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
        <MixBar
          good={stats.good}
          neutral={stats.neutral}
          bad={stats.rateBad}
          className="w-14 shrink-0 @4xl:w-16"
        />
        <span className="figures text-body truncate">
          <span className="font-semibold text-ink">{stats.bad} bad</span>
          <span className="text-muted"> · {percent(stats.badShare)}</span>
        </span>
        {stats.partial && !limited && <PartialMark />}
      </span>
    </HoverCard>
  );

  const complaintCell = shown ? (
    <HoverCard
      width={300}
      className="max-w-full min-w-0"
      card={
        <DetailCard title={shown.name}>
          <p>
            In {shown.count} of {withText} bad reviews, last {label}.
          </p>
          {tiedWith.length > 0 && (
            <p>
              Tied with{" "}
              {tiedWith.map((x) => x.name.toLowerCase()).join(" and ")}, also in{" "}
              {shown.count}.
            </p>
          )}
          {tooFew}
          {quotes.map((q) => (
            <p key={q.text} className="text-muted">
              “<Marked text={q.text} matched={q.matched} />”
            </p>
          ))}
        </DetailCard>
      }
    >
      <span className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
        <span className={`text-body truncate ${tone}`}>{shown.short}</span>
        <span className="figures text-small shrink-0 text-muted">
          {shown.count} of {withText}
        </span>
      </span>
    </HoverCard>
  ) : lead?.kind === "none" ? (
    <HoverCard
      width={280}
      className="max-w-full min-w-0"
      card={
        <DetailCard title="No common complaint">
          <p>
            {lead.distinct} different complaints, each in 1 of {withText} bad
            reviews, last {label}.
          </p>
        </DetailCard>
      }
    >
      <span className="text-body block truncate text-muted">
        No common complaint
      </span>
    </HoverCard>
  ) : (
    <span className="text-body block truncate text-muted">
      {stats.bad === 0
        ? "No bad reviews"
        : complaint
          ? "Not mentioned"
          : "No common complaint"}
    </span>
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
              bad={stats.rateBad}
              className="min-w-0 flex-1"
            />
            <span className="figures text-small shrink-0">
              <span className="font-semibold text-ink">{stats.bad} bad</span>
              <span className="text-muted"> · {percent(stats.badShare)}</span>
            </span>
            {stats.partial && !limited && <PartialMark />}
          </div>
          <div className="text-small mt-1 flex items-baseline justify-between gap-3 pl-5">
            <span className="min-w-0 truncate text-copy">{complaintLine}</span>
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
