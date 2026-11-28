"use client";

import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { leadBrief } from "@/lib/brief";
import {
  compareLead,
  complaintQuotes,
  focusComplaint,
  standing,
  standingWords,
  type Standing,
} from "@/lib/compare";
import { websiteDomain } from "@/lib/filter";
import { approxDate, percent, shortDate } from "@/lib/format";
import { mapsLink } from "@/lib/links";
import { allowedNames } from "@/lib/names";
import { replyWords, reviewWords } from "@/lib/quotes";
import { inRange } from "@/lib/range";
import type { SearchResult } from "@/lib/search";
import { leadStats, periodLabel, periodsFor, rankForPeriod } from "@/lib/stats";
import type { BusinessType } from "@/lib/themes";
import type { Review } from "@/lib/types";
import { copyText } from "./copy-button";
import { HoverCard } from "./hover-card";
import { Marked } from "./marked";
import { PageBar } from "./nav";
import { PeriodSelect } from "./period-select";
import { InfoTip } from "./info-tip";
import { CoverageNote, PartialMark, useListParams } from "./results-view";
import { button, card, link, text } from "./styles";
import { Toast, useToast } from "./toast";

type Props = {
  result: SearchResult;
  /** The search's name, for the top bar and the summary ("Plumbers in Austin, TX"). */
  title: string;
  type: BusinessType;
  index: number;
  nowIso: string;
  defaultPeriod: number;
  reviewsPulled: number;
  limited: boolean;
  /** The results page's starting review range, so Previous and Next follow the same list. */
  minReviews: number;
  maxReviews: number;
};

/** Every card on the page lifts off the white page the same way. */
const LIFT =
  "shadow-[0_1px_2px_rgba(16,24,40,0.05),0_2px_8px_rgba(16,24,40,0.06)]";

/** "Other complaints": bad reviews that match no complaint. */
const OTHER = "other";

/** One colour rule for every comparison on the page: green better than the others, red worse, ink level. */
const TONE: Record<Standing, string> = {
  better: "text-[#067647]",
  worse: "text-[#b42318]",
  level: "text-ink",
};

/**
 * One business, in the order a marketer decides whether to contact it (ui-base.md, Detail pages):
 * 1. The header: the name, one line comparing bad reviews, owner replies and the rating with competitors, the
 *    labelled contact line, and the period and "Copy for AI" at the top right like the results page's actions.
 * 2. "Complaints": one row per complaint, this business against the competitor average. The
 *    complaint the page leads with comes first and open: the one chosen on the results page, else their biggest
 *    weakness (lib/compare.ts focusComplaint), tagged.
 * 3. "Compliments": the same table, for good reviews.
 * Every comparison uses one colour rule (TONE). Every share shows its % first, then the counts.
 */
export function BusinessView({
  result,
  title,
  type,
  index,
  nowIso,
  defaultPeriod,
  reviewsPulled,
  limited,
  minReviews,
  maxReviews,
}: Props) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const startRange = useMemo(
    () => ({ min: minReviews, max: maxReviews }),
    [minReviews, maxReviews],
  );
  const { period, complaint, range, set, query } = useListParams(
    defaultPeriod,
    startRange,
    periodsFor(limited),
  );
  const label = periodLabel(period);
  const lead = result.leads.find((l) => l.index === index)!;
  const stats = useMemo(
    () => leadStats(lead, type, now, period),
    [lead, type, now, period],
  );
  // Every business checked in the range is the comparison's base. "Lead N of M" counts the results list, which shows
  // only businesses with bad reviews.
  const checked = useMemo(
    () =>
      rankForPeriod(
        result.leads.filter((l) => inRange(l.business.reviewCount, range)),
        type,
        now,
        period,
        complaint,
      ),
    [result, type, now, period, complaint, range],
  );
  const ranked = checked.filter((r) => r.stats.bad > 0);
  const position = ranked.findIndex((r) => r.lead.index === index);
  const pathname = usePathname();
  const listPath = pathname.slice(0, pathname.lastIndexOf("/"));
  const b = lead.business;
  const allowed = useMemo(
    () => allowedNames([lead.business.name, result.city]),
    [lead, result.city],
  );
  const { toast, notify, dismiss } = useToast();

  const target = checked.find((r) => r.lead.index === index) ?? { lead, stats };
  const cmp = compareLead(target, checked, complaint);
  const known = new Set(stats.themes.themes.map((t) => t.name));
  const unmatched = stats.badWithText.filter(
    (r) => !(lead.labels[r.id] ?? []).some((n) => known.has(n)),
  );
  // The page leads with one complaint: the one chosen on the results page, else their biggest weakness against
  // competitors (lib/compare.ts focusComplaint). The copy and the CSV lead with the same one.
  const focus = focusComplaint(cmp, complaint);
  const focusReviews = focus
    ? stats.badWithText.filter((r) =>
        lead.labels[r.id]?.includes(focus.fact.name),
      )
    : [];
  // Undefined until the user opens or closes a row: until then the top complaint is open, whichever it is after a
  // period change or new labels. Null once they close every row.
  const [pickedComplaint, setOpenComplaint] = useState<
    string | null | undefined
  >(undefined);
  const openComplaint =
    pickedComplaint === undefined ? (focus?.fact.id ?? null) : pickedComplaint;
  const [openPraise, setOpenPraise] = useState<string | null>(null);

  const copyForAi = async () => {
    const quotes = focus
      ? complaintQuotes(lead, focusReviews, focus.fact.name, allowed, 3)
      : [];
    const brief = leadBrief({
      business: b,
      search: title,
      label,
      cmp,
      chosen: complaint,
      quotes,
      checkedOn: result.createdAt,
    });
    notify(
      (await copyText(brief)) ? "Copied for AI." : "Copy failed. Try again.",
    );
  };

  const badTone = standing(cmp.bad.share, cmp.bad.others, false);
  // The bad share, the rating and the compliments cover only the reviews read in full. When those start after the
  // period's start (a busy business on the demo), the figures carry an ⓘ and their card names the start day once.
  // In a card whose figures start late, the warning line names the date once, so the sentences under it refer back.
  const window = cmp.since ? "in that time" : `in the last ${label}`;
  const sameWindow = cmp.since ? "in the same time" : `in the last ${label}`;
  // When the newest reviews read stop short of the period's start, the figures built on them carry an ⓘ and their
  // card says why, in one place: the sentence below.
  const shortRead: ReactNode = cmp.since ? (
    limited ? (
      <>
        The demo only looks back to {shortDate(cmp.since)}. Deploy your own copy
        for up to {reviewsPulled.toLocaleString("en-US")} reviews.
      </>
    ) : (
      `This app reads up to ${reviewsPulled.toLocaleString("en-US")} reviews per business, which here go back to ${shortDate(cmp.since)}.`
    )
  ) : null;
  const domain = websiteDomain(b.website);

  return (
    <>
      <PageBar
        crumbs={[
          { label: title, href: `${listPath}${query}`, soft: true },
          { label: b.name },
        ]}
      />
      <div className="@container mx-auto w-full max-w-[960px] px-(--gutter) pt-3 pb-10">
        {/* 1. Who they are, why they matter, how to reach them, and the page's actions. */}
        <header>
          {position >= 0 && (
            <p className={`${text.head} figures`}>
              Lead {position + 1} of {ranked.length}
            </p>
          )}
          <div className="mt-0.5 flex items-center gap-6">
            <h1 className={`${text.title} min-w-0 flex-1 truncate`}>
              {b.name}
            </h1>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              <PeriodSelect
                periods={periodsFor(limited)}
                value={period}
                onChange={(p) => set({ period: p })}
                small
              />
              <button
                type="button"
                onClick={copyForAi}
                className={button.primaryXs}
              >
                <span className="btn-label">Copy for AI</span>
              </button>
            </div>
          </div>

          <p className="text-small figures mt-2 flex flex-wrap gap-x-5 gap-y-1">
            {b.phone && (
              <Contact label="Phone">
                <a
                  href={`tel:${b.phone.replace(/[^+\d]/g, "")}`}
                  className={link}
                >
                  {b.phone}
                </a>
              </Contact>
            )}
            {b.website && (
              <Contact label="Website">
                <a
                  href={b.website}
                  target="_blank"
                  rel="noreferrer"
                  className={link}
                >
                  {domain ?? b.website}
                </a>
              </Contact>
            )}
            <Contact label="Address">
              <a
                href={mapsLink(b)}
                target="_blank"
                rel="noreferrer"
                className={link}
              >
                {b.address ?? "Open in Google Maps"}
              </a>
            </Contact>
          </p>

          {stats.partial && !limited && (
            <p className={`${text.meta} mt-2`}>
              <CoverageNote
                stats={stats}
                limited={limited}
                reviewsPulled={reviewsPulled}
              />
            </p>
          )}
        </header>

        {/* 2. The headline section: four figures against competitors, each with words saying better, worse or the same. */}
        <section aria-labelledby="compare" className="mt-6">
          {/* Every section's heading sits above its card, at the same size, so the page reads as one system. */}
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 id="compare" className={`${text.card} min-w-0 flex-1`}>
              How they compare with competitors
            </h2>
            <span className={`${text.meta} figures`}>
              {cmp.othersCount === 0
                ? "No other businesses in this search to compare against"
                : `Compared against ${cmp.othersCount} other ${cmp.othersCount === 1 ? "business" : "businesses"} in this search`}
            </span>
          </div>
          <div
            className={`${card} figures grid grid-cols-2 overflow-hidden @3xl:grid-cols-4 ${LIFT}`}
          >
            <Cell
              label="Bad reviews"
              counts={`${cmp.bad.count} of ${cmp.bad.of} reviews`}
              shortRead={shortRead}
              figure={cmp.bad.share === null ? "–" : percent(cmp.bad.share)}
              tone={badTone}
              others={cmp.bad.others === null ? null : percent(cmp.bad.others)}
              lines={[
                cmp.bad.share === null
                  ? `This business has no reviews in the last ${label}.`
                  : `This business had ${percent(cmp.bad.share)} (${cmp.bad.count} of ${cmp.bad.of}) bad reviews ${window}.`,
                cmp.bad.others === null
                  ? null
                  : `The average competitor had ${percent(cmp.bad.others)} bad reviews ${sameWindow}.`,
              ]}
            />
            <Cell
              label="Owner replies"
              counts={`${cmp.replies.replied} of ${cmp.replies.of} bad reviews`}
              figure={
                cmp.replies.share === null ? "–" : percent(cmp.replies.share)
              }
              tone={standing(cmp.replies.share, cmp.replies.others, true)}
              others={
                cmp.replies.others === null ? null : percent(cmp.replies.others)
              }
              lines={[
                cmp.replies.share === null
                  ? `This business has no bad reviews in the last ${label}.`
                  : `This business replied to ${percent(cmp.replies.share)} (${cmp.replies.replied} of ${cmp.replies.of}) of its bad reviews in the last ${label}.`,
                cmp.replies.others === null
                  ? null
                  : `The average competitor replied to ${percent(cmp.replies.others)} of its bad reviews in the last ${label}.`,
              ]}
            />
            <Cell
              label="Rating"
              counts={`${cmp.bad.of} ${cmp.bad.of === 1 ? "review" : "reviews"}`}
              shortRead={shortRead}
              figure={
                cmp.rating.period === null
                  ? "–"
                  : `${cmp.rating.period.toFixed(1)}★`
              }
              tone={standing(
                cmp.rating.period,
                cmp.rating.others,
                true,
                "rating",
              )}
              others={
                cmp.rating.others === null
                  ? null
                  : `${cmp.rating.others.toFixed(1)}★`
              }
              lines={[
                cmp.rating.period === null
                  ? `This business has no reviews in the last ${label}.`
                  : `This business scored ${cmp.rating.period.toFixed(1)} stars ${window}.`,
                cmp.rating.others === null
                  ? null
                  : `The average competitor scored ${cmp.rating.others.toFixed(1)} stars ${sameWindow}.`,
              ]}
            />
            <Cell
              label="All-time rating"
              counts={`${b.reviewCount.toLocaleString("en-US")} reviews on Google`}
              figure={
                cmp.rating.allTime === null
                  ? "–"
                  : `${cmp.rating.allTime.toFixed(1)}★`
              }
              tone={standing(
                cmp.rating.allTime,
                cmp.rating.othersAllTime,
                true,
                "rating",
              )}
              others={
                cmp.rating.othersAllTime === null
                  ? null
                  : `${cmp.rating.othersAllTime.toFixed(1)}★`
              }
              lines={[
                cmp.rating.allTime === null
                  ? "Google shows no all-time rating for this business."
                  : `This business has ${cmp.rating.allTime.toFixed(1)} stars on Google across ${b.reviewCount.toLocaleString("en-US")} reviews.`,
                cmp.rating.othersAllTime === null
                  ? null
                  : `The average competitor has ${cmp.rating.othersAllTime.toFixed(1)} stars on Google.`,
              ]}
            />
          </div>
        </section>

        {/* 3. Complaints. The complaint the page leads with comes first, open, with its tag. */}
        <CompareTable
          id="complain"
          gap="mt-10"
          kind="bad"
          count={`${stats.bad} bad ${stats.bad === 1 ? "review" : "reviews"}`}
          title="Customer complaints"
          column="This business"
          empty={`No bad reviews with text in the last ${label}.`}
          open={openComplaint}
          onOpen={setOpenComplaint}
          rows={[
            ...[...cmp.complaints]
              .sort(
                (x, y) =>
                  Number(y.id === focus?.fact.id) -
                  Number(x.id === focus?.fact.id),
              )
              .map((c) => ({
                id: c.id,
                name: c.short,
                tag:
                  c.id === focus?.fact.id && focus.reason === "gap"
                    ? "Biggest weakness"
                    : undefined,
                share: c.share,
                count: c.count,
                of: c.of,
                others: c.others,
                tone: standing(c.share, c.others, false),
                body: (
                  <Reviews
                    reviews={stats.badWithText.filter((r) =>
                      lead.labels[r.id]?.includes(c.name),
                    )}
                    allowed={allowed}
                    matched={(r) => lead.evidence[r.id]?.[c.name]}
                  />
                ),
              })),
            ...(unmatched.length
              ? [
                  {
                    id: OTHER,
                    name: "Other complaints",
                    share: stats.bad ? unmatched.length / stats.bad : 0,
                    count: unmatched.length,
                    of: stats.bad,
                    others: null,
                    tone: "level" as Standing,
                    body: (
                      <Reviews
                        reviews={unmatched}
                        allowed={allowed}
                        matched={() => undefined}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />

        {/* 4. Compliments: the same table, for good reviews. */}
        <CompareTable
          id="like"
          gap="mt-10"
          kind="good"
          count={`${stats.good} good ${stats.good === 1 ? "review" : "reviews"}`}
          shortRead={shortRead}
          title="Customer compliments"
          column="This business"
          empty="Not enough good reviews with words to find compliments."
          open={openPraise}
          onOpen={setOpenPraise}
          rows={cmp.strengths.map((s) => ({
            id: s.id,
            name: s.name,
            share: s.share,
            count: s.count,
            of: s.of,
            others: s.others,
            tone: standing(s.share, s.others, true),
            body: (
              <ol className="max-h-[280px] overflow-y-auto rounded-[8px] border border-rule bg-white px-3 py-0.5 [scrollbar-color:var(--edge)_transparent] [scrollbar-width:thin]">
                {(lead.praiseQuotes[s.id] ?? []).map((q, i) => (
                  <li
                    key={i}
                    className="text-small border-t border-rule py-2 text-ink first:border-t-0"
                  >
                    <span className="text-label figures block text-muted">
                      {shortDate(q.day)}
                    </span>
                    “{q.text}”
                  </li>
                ))}
              </ol>
            ),
          }))}
        />
      </div>
      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

/** A labelled contact field: the label stays, the value is a link. */
function Contact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="min-w-0">
      <span className="mr-1.5 font-semibold text-muted">{label}</span>
      {children}
    </span>
  );
}

/**
 * One figure in the headline section: its label, the figure coloured against competitors with the words that say it
 * ("Better than competitors"), its counts, and the competitor figure. Its hover card says the same in sentences,
 * this business first, then competitors.
 */
function Cell({
  label,
  figure,
  tone,
  others,
  counts,
  shortRead,
  lines,
}: {
  label: string;
  figure: string;
  tone: Standing;
  others: string | null;
  counts: string;
  /** Why the figure covers less than the period, when it does: an ⓘ beside the figure, the reason first in its card. */
  shortRead?: ReactNode;
  /** The hover card's sentences. A null line is left out. */
  lines: (string | null)[];
}) {
  return (
    <HoverCard
      width={280}
      className="min-w-0 border-rule [&:nth-child(n+3)]:border-t @3xl:[&:nth-child(n+2)]:border-l @3xl:[&:nth-child(n+3)]:border-t-0 [&:nth-child(even)]:border-l"
      card={
        <div className="text-small figures space-y-1.5 text-ink">
          <p className="font-semibold">{label}</p>
          {shortRead && (
            <p className="flex items-start gap-1.5 text-warn">
              {/* The same ⓘ as beside the figure, so the sentence reads as its explanation. */}
              <span className="flex h-[1lh] w-3 shrink-0 items-center justify-center">
                <PartialMark tone="warn" />
              </span>
              <span>{shortRead}</span>
            </p>
          )}
          {lines
            .filter((l): l is string => l !== null)
            .map((l) => (
              // A dot in the same 12px column as the ⓘ, so every sentence starts at the same edge.
              <p key={l} className="flex items-start gap-1.5">
                <span
                  aria-hidden
                  className="flex h-[1lh] w-3 shrink-0 items-center justify-center"
                >
                  <span className="size-1 rounded-full bg-muted" />
                </span>
                <span>{l}</span>
              </p>
            ))}
        </div>
      }
    >
      <span tabIndex={0} className="grid w-full gap-1 px-4 py-3">
        <span className={`${text.head} mb-1`}>{label}</span>
        <span className="flex items-center gap-1.5">
          <span className={`text-value font-semibold ${TONE[tone]}`}>
            {figure}
          </span>
          {shortRead && <PartialMark tone="warn" />}
        </span>
        <span className="text-small text-copy">{counts}</span>
        <span className={`text-small font-semibold ${TONE[tone]}`}>
          {standingWords(tone, others)}
        </span>
      </span>
    </HoverCard>
  );
}

type Row = {
  id: string;
  name: string;
  /** A short note after the name, such as "Biggest weakness". */
  tag?: string;
  share: number;
  count: number;
  of: number;
  others: number | null;
  tone: Standing;
  body: ReactNode;
};

/**
 * A table of complaints or praise: one row each, their share (% first, then the counts) against the others' share.
 * The whole row opens and closes its customers' words (ui-base.md, Groups that open). One row open at a time.
 */
function CompareTable({
  id,
  gap,
  kind,
  count,
  shortRead,
  title,
  column,
  empty,
  rows,
  open,
  onOpen,
}: {
  id: string;
  /** Space above the table: two tables need clear air between them, or they read as one. */
  gap: string;
  /** Which side the table is: its title row is tinted red for bad, green for good. */
  kind: "bad" | "good";
  /** What the shares count, at the title row's right end: "24 bad reviews with text". */
  count: string;
  /** Why the shares cover less than the period, when they do: an ⓘ beside the count. */
  shortRead?: ReactNode;
  title: string;
  column: string;
  empty: string;
  rows: Row[];
  open: string | null;
  onOpen: (id: string | null) => void;
}) {
  const grid =
    "grid grid-cols-[minmax(0,1fr)_9rem_1rem] @xl:grid-cols-[minmax(0,1fr)_10rem_10rem_1rem] items-center gap-4";
  // Colour in small elements only, as design systems do (Primer, Atlassian): a square before the heading and the
  // count pill, red for complaints and green for compliments. Rows hover in a light shade of that colour and open in
  // a slightly stronger one, with the reviews.
  const tint =
    kind === "bad"
      ? {
          dot: "bg-[#b42318]",
          pill: "bg-[#fdf1f0] text-[#b42318]",
          hover: "hover:bg-[#fef8f7]",
          open: "bg-[#fdf1f0]",
        }
      : {
          dot: "bg-[#067647]",
          pill: "bg-[#ebf7f2] text-[#067647]",
          hover: "hover:bg-[#f5fbf8]",
          open: "bg-[#ebf7f2]",
        };
  return (
    <section aria-labelledby={id} className={gap}>
      {/* The section heading sits above its card, like every section on the page: heading, then the grey column band,
          then the rows (option C, 28 Nov). Colour only in the square and the pill. */}
      <div className="mb-2 flex items-center gap-2.5">
        <span
          aria-hidden
          className={`size-2.5 shrink-0 rounded-[3px] ${tint.dot}`}
        />
        <h2 id={id} className={`${text.card} min-w-0 flex-1`}>
          {title}
        </h2>
        <span className="flex shrink-0 items-center gap-1.5">
          <span
            className={`text-small figures rounded-full px-2 py-0.5 font-semibold ${tint.pill}`}
          >
            {count}
          </span>
          {shortRead && (
            <InfoTip label="Why fewer reviews" width={260} tone="warn">
              <p className="flex items-start gap-1.5 text-warn">
                {/* The same ⓘ as beside the figure, so the sentence reads as its explanation. */}
                <span className="flex h-[1lh] w-3 shrink-0 items-center justify-center">
                  <PartialMark tone="warn" />
                </span>
                <span>{shortRead}</span>
              </p>
            </InfoTip>
          )}
        </span>
      </div>
      <div className={`${card} overflow-hidden ${LIFT}`}>
        {rows.length === 0 ? (
          <p className={`${text.body} px-4 py-3`}>{empty}</p>
        ) : (
          <>
            <div
              className={`${grid} ${text.head} border-b border-rule bg-status px-4 py-2`}
            >
              <span>{id === "like" ? "Compliment" : "Complaint"}</span>
              <span className="text-right">{column}</span>
              <span className="hidden text-right @xl:block">
                Competitor average
              </span>
              <span />
            </div>
            <ul>
              {rows.map((r) => {
                const isOpen = r.id === open;
                return (
                  <li
                    key={r.id}
                    className="border-b border-rule last:border-b-0"
                  >
                    {/* ui-check-ignore: the whole row opens and closes. Its chevron is a function icon. */}
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => onOpen(isOpen ? null : r.id)}
                      className={`${grid} relative min-h-11 w-full px-4 py-3 text-left ${isOpen ? tint.open : tint.hover}`}
                    >
                      {isOpen && (
                        <span
                          aria-hidden
                          className="absolute inset-y-2 -left-px w-[3px] rounded-full bg-ink"
                        />
                      )}
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="text-body truncate font-semibold text-ink">
                          {r.name}
                        </span>
                        {r.tag && (
                          <span className="text-label shrink-0 rounded-[3px] bg-[#fdf1f0] px-1.5 leading-4 font-semibold text-[#b42318]">
                            {r.tag}
                          </span>
                        )}
                      </span>
                      <span className="text-body figures text-right whitespace-nowrap">
                        <b className={`font-semibold ${TONE[r.tone]}`}>
                          {percent(r.share)}
                        </b>{" "}
                        <span className="text-small text-muted">
                          ({r.count} of {r.of})
                        </span>
                      </span>
                      <span className="text-small figures hidden text-right text-muted @xl:block">
                        {r.others === null ? "–" : percent(r.others)}
                      </span>
                      <svg
                        aria-hidden
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className={`text-muted transition-transform ${isOpen ? "rotate-180" : ""}`}
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                    <div
                      className="ui-expand"
                      data-open={isOpen}
                      inert={!isOpen}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <div className={`${tint.open} px-4 pb-3`}>{r.body}</div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

/** The bad reviews of one complaint, newest first, the matched words in bold. */
function Reviews({
  reviews,
  allowed,
  matched,
}: {
  reviews: Review[];
  allowed: Set<string>;
  matched: (r: Review) => string | undefined;
}) {
  return (
    <ol className="max-h-[280px] overflow-y-auto rounded-[8px] border border-rule bg-white px-3 py-0.5 [scrollbar-color:var(--edge)_transparent] [scrollbar-width:thin]">
      {reviews.map((r) => (
        <ReviewItem
          key={r.id}
          review={r}
          allowed={allowed}
          matched={matched(r)}
        />
      ))}
    </ol>
  );
}

/** One bad review: stars, date and owner reply as small tags, then its words. Never the reviewer. */
function ReviewItem({
  review: r,
  allowed,
  matched,
}: {
  review: Review;
  allowed: Set<string>;
  matched: string | undefined;
}) {
  const words = reviewWords(r, allowed);
  return (
    <li className="border-t border-rule py-2 first:border-t-0">
      <p className="text-label figures flex flex-wrap items-center gap-1.5 text-muted">
        {r.rating !== null && (
          <span
            className={`rounded-[3px] px-1.5 leading-4 font-semibold ${r.rating <= 1 ? "bg-[#fdf1f0] text-[#b42318]" : "bg-[#fef6ee] text-[#b54708]"}`}
          >
            {r.rating}★
          </span>
        )}
        {r.isoDate && <span>{shortDate(r.isoDate)}</span>}
        {r.ownerReplied && (
          <HoverCard
            width={320}
            card={
              <ReplyCard
                reply={r.ownerReply}
                when={r.ownerReplyWhen}
                allowed={allowed}
              />
            }
          >
            <span
              tabIndex={0}
              className="rounded-[3px] bg-[#ebf7f2] px-1.5 leading-4 text-[#0f7a57]"
            >
              Owner replied
            </span>
          </HoverCard>
        )}
      </p>
      <p className="text-small mt-0.5 text-ink">
        {words ? (
          <>
            “<Marked text={words} matched={matched} />”
          </>
        ) : (
          <span className="text-muted">
            Every sentence of this review names a person, so its words are not
            shown.
          </span>
        )}
      </p>
    </li>
  );
}

function ReplyCard({
  reply,
  when,
  allowed,
}: {
  reply: string | null | undefined;
  when: Review["ownerReplyWhen"];
  allowed: Set<string>;
}) {
  const words = reply ? replyWords(reply, allowed) : "";
  return (
    <div className="text-small space-y-1.5 text-copy">
      <p className="font-semibold text-ink">
        Owner&rsquo;s reply
        {when && (
          <span className="figures font-normal text-muted">
            {" "}
            · {approxDate(when)}
          </span>
        )}
      </p>
      <p className={words ? "text-ink" : "text-muted"}>
        {reply === undefined
          ? "This business was checked before the app kept reply text. Refresh the search to see it."
          : words
            ? `“${words}”`
            : "Every sentence of this reply names a person, so its words are not shown."}
      </p>
    </div>
  );
}
