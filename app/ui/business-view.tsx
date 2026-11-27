"use client";

import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { websiteDomain } from "@/lib/filter";
import { mapsLink } from "@/lib/links";
import { ago, approxDate, percent, shortDate } from "@/lib/format";
import { fillDrafts, topComplaint } from "@/lib/pitch";
import { allowedNames } from "@/lib/names";
import { replyWords, reviewWords } from "@/lib/quotes";
import { inRange } from "@/lib/range";
import type { SearchResult } from "@/lib/search";
import {
  leadStats,
  periodLabel,
  periodsFor,
  praiseOfOthers,
  rankForPeriod,
  STANDS_OUT,
} from "@/lib/stats";
import type { BusinessType, PitchTheme } from "@/lib/themes";
import type { Review } from "@/lib/types";
import { CopyButton } from "./copy-button";
import { Marked } from "./marked";
import { HoverCard } from "./hover-card";
import { PeriodSelect } from "./period-select";
import {
  CoverageNote,
  FALL,
  ratingDelta,
  trendWords,
  useListParams,
} from "./results-view";
import { TrendBadge } from "./trend-badge";
import { PageBar } from "./nav";
import { SoftLink } from "./soft-link";
import { button, card, link, text } from "./styles";
import { Toast, useToast } from "./toast";

type Props = {
  result: SearchResult;
  /** The search's name, for the top bar. */
  title: string;
  type: BusinessType;
  index: number;
  nowIso: string;
  defaultPeriod: number;
  reviewsPulled: number;
  limited: boolean;
  senderName: string;
  /** The results page's starting review range, so Previous and Next follow the same list. */
  minReviews: number;
  maxReviews: number;
};

/** One complaint group: the bad reviews that mention it, and its pitch when a tool can fix it. */
type Group = {
  id: string;
  name: string;
  /** The theme's full name, as review labels store it. Empty for "Other complaints". */
  themeName: string;
  count: number;
  reviews: Review[];
  theme: PitchTheme | null;
};

/** The "Other complaints" group: bad reviews that match no complaint. */
const OTHER = "other";

/**
 * One business, in the order a user works (mockup: oss-app-notes/one-star-lead-notes/mockups/05-business-page-v2.html):
 * 1. The header says why it is a lead, in one sentence, and how to reach it.
 * 2. Left, "Choose what to pitch": its bad reviews grouped by complaint. Opening a group chooses it and lists every
 *    review in it. Right, "Copy and send": the drafts written from that choice, in the chosen colour, kept in view.
 * 3. "Review stats" across the bottom: the numbers and what customers praise, for checking.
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
  senderName,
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
  // Previous and Next follow the results list: inside the review range, businesses with bad reviews only.
  const ranked = useMemo(
    () =>
      rankForPeriod(
        result.leads.filter((l) => inRange(l.business.reviewCount, range)),
        type,
        now,
        period,
        complaint,
      ).filter((r) => r.stats.bad > 0),
    [result, type, now, period, complaint, range],
  );
  const position = ranked.findIndex((r) => r.lead.index === index);
  const prev = position >= 0 ? ranked[position - 1]?.lead : undefined;
  const next = position >= 0 ? ranked[position + 1]?.lead : undefined;
  const pathname = usePathname();
  const listPath = pathname.slice(0, pathname.lastIndexOf("/"));
  const b = lead.business;
  const total = stats.badWithText.length;
  const allowed = useMemo(
    () => allowedNames([lead.business.name, result.city]),
    [lead, result.city],
  );

  // Every complaint with at least one review, most first, then the reviews that match none.
  const groups = useMemo((): Group[] => {
    const known = new Set(stats.themes.themes.map((t) => t.name));
    const list: Group[] = stats.themes.themes
      .filter((t) => t.count > 0)
      .map((t) => ({
        id: t.id,
        name: t.short,
        themeName: t.name,
        count: t.count,
        reviews: stats.badWithText.filter((r) =>
          lead.labels[r.id]?.includes(t.name),
        ),
        theme: t.pitch
          ? (type.themes.find((p) => p.id === t.id) ?? null)
          : null,
      }));
    const other = stats.badWithText.filter(
      (r) => !(lead.labels[r.id] ?? []).some((n) => known.has(n)),
    );
    if (other.length > 0)
      list.push({
        id: OTHER,
        name: "Other complaints",
        themeName: "",
        count: other.length,
        reviews: other,
        theme: null,
      });
    return list;
  }, [stats, lead, type]);

  // The group chosen first: the complaint picked on the results page, else the biggest one a tool can fix.
  const first =
    groups.find((g) => g.id === complaint && g.theme) ??
    groups.find((g) => g.theme) ??
    groups[0];
  const [picked, setPicked] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);
  const chosen = groups.find((g) => g.id === picked) ?? first;
  const choose = (id: string) => {
    if (id === chosen?.id) setExpanded(!expanded);
    else {
      setPicked(id);
      setExpanded(true);
    }
  };
  const drafts =
    chosen?.theme && stats.enough
      ? fillDrafts({ theme: chosen.theme, count: chosen.count }, total, {
          recentMonths: period,
          senderName,
        })
      : null;

  // Each praise next to the other businesses in the search: above or below their average by 10 points or more.
  const praise = useMemo(() => {
    const others = praiseOfOthers(result.leads, index, now, period);
    return {
      others,
      rows: stats.praise.themes.map((t) => {
        const theirs = others.share(t.id);
        const gap = theirs === null ? 0 : t.share - theirs;
        const vs: "above" | "below" | "avg" =
          theirs !== null &&
          t.count >= STANDS_OUT.minCount &&
          gap >= STANDS_OUT.points
            ? "above"
            : theirs !== null && -gap >= STANDS_OUT.points
              ? "below"
              : "avg";
        return { ...t, theirs, vs };
      }),
    };
  }, [result.leads, index, now, period, stats]);
  const { toast, notify } = useToast();
  // The header names a top complaint only when one clearly leads (topComplaint in lib/pitch.ts).
  const top = topComplaint(stats.themes.themes);

  return (
    <>
      <PageBar
        crumbs={[
          { label: title, href: `${listPath}${query}`, soft: true },
          { label: b.name },
        ]}
      />
      <div className="@container mx-auto w-full max-w-[1200px] px-(--gutter) pt-3 pb-10">
        {/* 1. Why this business is a lead, and how to reach it. */}
        <header>
          <div className="flex items-start gap-6">
            {/* The name truncates, so Previous and Next stay at the top right at any width. */}
            <div className="min-w-0 flex-1">
              {position >= 0 && (
                <p className={`${text.head} figures`}>
                  Lead {position + 1} of {ranked.length}
                </p>
              )}
              <h1 className={`${text.title} mt-0.5 truncate`}>{b.name}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <StepLink
                href={prev ? `${listPath}/${prev.index}${query}` : null}
                label="Previous"
              />
              <StepLink
                href={next ? `${listPath}/${next.index}${query}` : null}
                label="Next"
              />
            </div>
          </div>
          {/* Why it is a lead, across the full width, then how to reach it on one labelled line. */}
          <p className="text-heading figures mt-2 text-ink">
            {stats.bad === 0 ? (
              `No bad reviews in the last ${label}.`
            ) : (
              <>
                <span className="font-semibold text-[#b42318]">
                  {stats.bad} bad {stats.bad === 1 ? "review" : "reviews"}
                </span>{" "}
                in the last {label}.{top && total > 0 && " "}
                {top?.kind === "one" && (
                  <>
                    The top complaint is {top.theme.short.toLowerCase()}:{" "}
                    <b className="font-semibold whitespace-nowrap">
                      {top.theme.count} of {total}
                    </b>
                    .
                  </>
                )}
                {top?.kind === "tie" && (
                  <>
                    The top complaints are{" "}
                    {top.themes.map((x) => x.short.toLowerCase()).join(" and ")}
                    :{" "}
                    <b className="font-semibold whitespace-nowrap">
                      {top.themes[0].count} each of {total}
                    </b>
                    .
                  </>
                )}
                {top?.kind === "none" &&
                  "The complaints are all different: none appears in more than 1 bad review."}
              </>
            )}
          </p>
          <dl
            className={`${text.body} mt-1.5 flex flex-wrap items-baseline gap-x-5 gap-y-1`}
          >
            <ContactItem label="Phone">
              {b.phone ? (
                <a
                  href={`tel:${b.phone.replace(/[^+\d]/g, "")}`}
                  className={`${link} figures`}
                >
                  {b.phone}
                </a>
              ) : (
                <span className="text-muted">Not listed</span>
              )}
            </ContactItem>
            <ContactItem label="Website">
              {b.website ? (
                <a
                  href={b.website}
                  target="_blank"
                  rel="noreferrer"
                  className={link}
                >
                  {websiteDomain(b.website) ?? b.website}
                </a>
              ) : (
                <span className="text-muted">Not listed</span>
              )}
            </ContactItem>
            <ContactItem label="Address">
              <a
                href={mapsLink(b)}
                target="_blank"
                rel="noreferrer"
                className={link}
              >
                {shortAddress(b.address, b.name) ?? "Open in Google Maps"}
              </a>
            </ContactItem>
          </dl>
        </header>

        {/* 2. The numbers behind the lead, then what customers dislike and like, before the work. */}
        <section
          aria-label="Review statistics"
          className="mt-5 min-w-0 rounded-[8px] border border-rule bg-panel"
        >
          <div className="flex items-start gap-3 px-4 pt-3 pb-2.5">
            {/* The title and its note wrap in the space left, so the period stays at the top right at any width. */}
            <div className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className={text.card}>Review statistics</h2>
              {stats.partial && stats.coverageStart && (
                <span className={text.meta}>
                  <span>
                    <CoverageNote
                      stats={stats}
                      limited={limited}
                      reviewsPulled={reviewsPulled}
                    />
                  </span>
                </span>
              )}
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
          {/* One quiet row of four facts, then praise in two columns, so the section stays short on a wide screen. */}
          <dl className="figures mx-4 grid grid-cols-2 overflow-hidden rounded-[6px] border border-rule bg-white @3xl:grid-cols-4">
            <Fact
              label="Rating"
              note={
                b.rating !== null
                  ? `${b.rating.toFixed(1)}★ all time`
                  : "No all-time rating"
              }
            >
              {stats.rating === null ? (
                <span className="text-muted">No reviews</span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  {stats.rating.toFixed(1)}★
                  <HoverCard
                    width={260}
                    card={
                      <RatingCard
                        recent={stats.rating}
                        allTime={b.rating}
                        label={label}
                      />
                    }
                  >
                    <span tabIndex={0} className="inline-flex">
                      <TrendBadge
                        delta={ratingDelta(b.rating, stats.rating)}
                        threshold={-FALL}
                        describe={trendWords(
                          ratingDelta(b.rating, stats.rating),
                          b.rating,
                        )}
                      />
                    </span>
                  </HoverCard>
                </span>
              )}
            </Fact>
            <Fact
              label="Bad reviews"
              note={`${stats.rateBad} of ${stats.total} reviews`}
            >
              {percent(stats.badShare)}
            </Fact>
            <Fact
              label="Owner replied"
              note={
                stats.bad === 0
                  ? "No bad reviews to reply to"
                  : `${stats.ownerReplied} of ${stats.bad} bad reviews`
              }
            >
              {stats.bad === 0 ? (
                <span className="text-muted">–</span>
              ) : (
                percent(stats.ownerReplied / stats.bad)
              )}
            </Fact>
            <Fact
              label="Latest bad review"
              note={
                stats.latestBad
                  ? shortDate(stats.latestBad)
                  : `None in ${label}`
              }
            >
              {stats.latestBad ? (
                ago(stats.latestBad, now)
              ) : (
                <span className="text-muted">–</span>
              )}
            </Fact>
          </dl>

          {/* What customers dislike and like: one bar each, side by side, red shades and green shades. Each part opens a hover card. */}
          <div className="grid grid-cols-1 gap-x-8 gap-y-2.5 px-4 pt-3 pb-3.5 @3xl:grid-cols-2">
            <BarLine
              title="What customers dislike"
              empty={
                total === 0
                  ? `No bad reviews with text in the last ${label}.`
                  : null
              }
              parts={groups.map((g, i) => ({
                id: g.id,
                weight: g.count,
                color: g.id === OTHER ? OTHER_GREY : shade(REDS, i),
                label: `${g.name}: ${g.count} of ${total} bad reviews`,
                card: (
                  <ComplaintCard
                    group={g}
                    color={g.id === OTHER ? OTHER_GREY : shade(REDS, i)}
                    total={total}
                  />
                ),
              }))}
            />
            <BarLine
              title="What customers like"
              empty={
                stats.praise.read === 0
                  ? `No good reviews with 8 or more words in the last ${label}.`
                  : null
              }
              parts={praise.rows.map((t, i) => ({
                id: t.id,
                weight: t.count,
                color: shade(GREENS, i),
                label: `${t.short}: ${t.count} of ${stats.praise.read} good reviews`,
                card: (
                  <PraiseCard
                    name={t.short}
                    color={shade(GREENS, i)}
                    count={t.count}
                    read={stats.praise.read}
                    share={t.share}
                    theirs={t.theirs}
                    vs={t.vs}
                  />
                ),
              }))}
            />
          </div>
        </section>
        {/* 3. The work: choose a complaint on the left, copy the drafts on the right. */}
        <div className="mt-4 grid grid-cols-1 items-start gap-4 @4xl:grid-cols-2">
          <section className={card}>
            <StepTitle step={1} title="Choose what to pitch">
              {total === 0
                ? `No bad reviews with text in the last ${label}.`
                : `Their ${total} bad ${total === 1 ? "review" : "reviews"} with text in the last ${label}, grouped by complaint. Open one to read every review in it. The drafts follow the complaint you open.`}
            </StepTitle>
            {groups.length > 0 && (
              <div className="px-4 pt-2 pb-4">
                <ul className="rounded-[8px] border border-rule">
                  {groups.map((g, i) => (
                    <ComplaintGroup
                      key={g.id}
                      group={g}
                      total={total}
                      chosen={g.id === chosen?.id}
                      open={g.id === chosen?.id && expanded}
                      first={i === 0}
                      last={i === groups.length - 1}
                      allowed={allowed}
                      evidence={lead.evidence}
                      onChoose={() => choose(g.id)}
                    />
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section
            className={`min-w-0 rounded-[8px] border @4xl:sticky @4xl:top-4 ${drafts ? "border-pick-edge bg-pick" : "border-rule bg-white"}`}
          >
            <StepTitle step={2} title="Copy and send">
              {drafts && chosen ? (
                <>
                  Written for <b className={text.strong}>{chosen.name}</b>, the
                  complaint you chose.
                </>
              ) : !stats.enough ? (
                `Fewer than 3 bad reviews in the last ${label}, so there is not enough to write an honest pitch. Try a longer period below.`
              ) : chosen ? (
                "No tool fixes this complaint, so there is no pitch for it. Open another complaint to write one."
              ) : (
                "The bad reviews in this period do not point to a complaint a fix could answer, so there is no pitch."
              )}
            </StepTitle>
            {drafts && (
              <div className="grid gap-3.5 px-4 pt-3.5">
                <Draft
                  title="Email"
                  body={drafts.email}
                  what="Email"
                  notify={notify}
                />
                <Draft
                  title="Text message"
                  body={drafts.text}
                  what="Text message"
                  notify={notify}
                />
              </div>
            )}
            {(b.phone || b.website) && (
              <div
                className={`mt-4 flex flex-wrap gap-2 border-t px-4 pt-3 pb-3.5 ${drafts ? "border-pick-edge" : "border-rule"}`}
              >
                {b.phone && (
                  <a
                    href={`tel:${b.phone.replace(/[^+\d]/g, "")}`}
                    className={`${button.primary} figures`}
                  >
                    Call {b.phone}
                  </a>
                )}
                {b.website && (
                  <a
                    href={b.website}
                    target="_blank"
                    rel="noreferrer"
                    className={button.secondary}
                  >
                    Open website
                  </a>
                )}
              </div>
            )}
          </section>
        </div>

        <Toast toast={toast} />
      </div>
    </>
  );
}

/** One contact detail: a muted label, then its link. Each stays on one line and wraps as a whole. */
function ContactItem({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-baseline gap-1.5">
      <dt className="text-small shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 truncate">{children}</dd>
    </div>
  );
}

/** The address without the business name Google sometimes puts in front: "Lakeview Plumbing, 101 Sample St" -> "101 Sample St". */
function shortAddress(address: string | null, name: string): string | null {
  if (!address) return null;
  return address.toLowerCase().startsWith(`${name.toLowerCase()}, `)
    ? address.slice(name.length + 2)
    : address;
}

/** A step's title with its number, and one line under it that lines up with the title text. */
function StepTitle({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="px-4 pt-3.5">
      <h2 className={`${text.card} flex items-center gap-2`}>
        <span
          aria-hidden
          className="text-label inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-ink font-semibold text-white"
        >
          {step}
        </span>
        <span>
          <span className="sr-only">Step {step}: </span>
          {title}
        </span>
      </h2>
      <p className={`${text.meta} mt-0.5 pl-7`}>{children}</p>
    </div>
  );
}

/**
 * One complaint: a radio-like marker when it can be pitched, its name and pitch, its count with a bar, and a chevron.
 * The chosen one carries the sidebar's selected pill on the list's edge and the chosen colour. Opened, its reviews sit in
 * their own scrolling card under it.
 */
function ComplaintGroup({
  group: g,
  total,
  chosen,
  open,
  first,
  last,
  allowed,
  evidence,
  onChoose,
}: {
  group: Group;
  total: number;
  chosen: boolean;
  open: boolean;
  first: boolean;
  last: boolean;
  allowed: Set<string>;
  /** The words that matched each review, per complaint, for showing them in bold. */
  evidence: Record<string, Record<string, string>>;
  onChoose: () => void;
}) {
  const replied = g.reviews.filter((r) => r.ownerReplied).length;
  const fill = chosen ? "bg-pick" : "";
  const corner = `${first ? "rounded-t-[7px]" : ""} ${last && !open ? "rounded-b-[7px]" : ""}`;
  return (
    <li className="border-t border-rule first:border-t-0">
      {/* ui-check-ignore: the whole row opens and closes. Its chevron is a function icon, like the results rows'. */}
      <button
        type="button"
        aria-expanded={open}
        onClick={onChoose}
        className={`relative flex w-full items-center gap-3 px-3 py-2.5 text-left ${corner} ${fill || "hover:bg-pick"}`}
      >
        {chosen && g.theme && (
          <span
            aria-hidden
            className="absolute inset-y-2 -left-0.5 w-[3px] rounded-full bg-ink"
          />
        )}
        <span
          aria-hidden
          className={`size-4 shrink-0 rounded-full bg-white ${g.theme ? (chosen ? "border-[5px] border-ink" : "border-[1.5px] border-edge") : "invisible"}`}
        />
        <span className="min-w-0 flex-1">
          <span
            className={`text-body block font-semibold ${g.theme ? "text-ink" : "text-copy"}`}
          >
            {g.name}
          </span>
          <span className={`${text.meta} block`}>
            {g.theme
              ? `Pitch: ${g.theme.angle}`
              : g.id === OTHER
                ? "Not in any complaint above"
                : "No tool fixes this, so there is no pitch"}
          </span>
        </span>
        <span className="flex w-32 shrink-0 flex-col gap-1 @max-xl:w-auto">
          <span className={`${text.meta} figures text-right whitespace-nowrap`}>
            <b className={text.strong}>{g.count}</b> of {total} bad reviews
          </span>
          <span
            aria-hidden
            className="flex h-1.5 justify-end rounded-full bg-rule"
          >
            <span
              className={`block h-full rounded-full ${g.theme ? "bg-[#c8372d]" : "bg-edge"}`}
              style={{ width: `${Math.round((g.count / total) * 100)}%` }}
            />
          </span>
        </span>
        <svg
          aria-hidden
          className={`shrink-0 transition-transform ${open ? "rotate-90 text-ink" : "text-muted"}`}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
      <div className="ui-expand" data-open={open} inert={!open}>
        {/* Padding sits inside the collapsing child, or a closed panel keeps its padding as a gap under the row. */}
        <div className={`${fill} ${last ? "rounded-b-[7px]" : ""}`}>
          <div className="pt-1 pr-3 pb-3 pl-10 @max-xl:pl-3">
            <p className={`${text.head} mb-1.5`}>
              {g.count} {g.count === 1 ? "review" : "reviews"}
              {g.count > 1 && ", newest first"} ·{" "}
              {replied === 0
                ? "no owner reply"
                : g.count === 1
                  ? "owner replied"
                  : `owner replied to ${replied}`}
            </p>
            <ol className="max-h-[280px] overflow-y-auto rounded-[8px] border border-rule bg-white px-3 py-0.5 [scrollbar-color:var(--edge)_transparent] [scrollbar-width:thin]">
              {g.reviews.map((r) => (
                <ReviewItem
                  key={r.id}
                  review={r}
                  allowed={allowed}
                  matched={
                    g.themeName ? evidence[r.id]?.[g.themeName] : undefined
                  }
                />
              ))}
            </ol>
          </div>
        </div>
      </div>
    </li>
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
  /** The words that put this review in the open group. Shown in bold. */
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

/**
 * Bar shades: red for dislikes, green for likes, so each bar reads at a glance. Parts come biggest first, so the darkest
 * shade is the biggest part, and the 2px gaps keep neighbours apart. The lightest steps stay visible on white.
 */
const REDS = [
  "#8f1b17",
  "#a81f17",
  "#c3352b",
  "#d64d42",
  "#e2675e",
  "#ea867e",
  "#f1a49e",
  "#f6c1bc",
];
const GREENS = [
  "#0b5c40",
  "#0e7050",
  "#168b64",
  "#28a379",
  "#4ab68e",
  "#70c7a5",
  "#98d8bd",
  "#bde6d4",
];
const OTHER_GREY = "#9aa6b6";
const shade = (steps: string[], i: number) =>
  steps[Math.min(i, steps.length - 1)];

const PRAISE_TEXT = {
  above: "text-[#0f7a57]",
  below: "text-[#b54708]",
  avg: "text-muted",
};

/**
 * The hover card for one strength. What a user needs before mentioning it to the owner: how many customers praised it,
 * and whether that is a real strength or a weak spot next to the other businesses in the search.
 */
function PraiseCard({
  name,
  color,
  count,
  read,
  share,
  theirs,
  vs,
}: {
  name: string;
  color: string;
  count: number;
  read: number;
  share: number;
  theirs: number | null;
  vs: "above" | "below" | "avg";
}) {
  return (
    <div className="text-small figures text-copy">
      <CardTitle color={color}>{name}</CardTitle>
      <Headline value={percent(share)}>
        <span className="block text-ink">
          {count} of {read} good reviews
        </span>
        {theirs !== null && (
          <span className={`block ${PRAISE_TEXT[vs]}`}>
            {/* The average is across the other businesses checked in this search. */}
            {vs === "above" ? "Above" : vs === "below" ? "Below" : "Close to"}{" "}
            the {percent(theirs)} average in this search
          </span>
        )}
      </Headline>
    </div>
  );
}

/** A part of a likes or dislikes bar. */
type Part = {
  id: string;
  weight: number;
  color: string;
  /** For screen readers: the part's name and count. */
  label: string;
  card: React.ReactNode;
};

/** A bar's title and the bar on one line. When there is nothing to show, the title and why. */
function BarLine({
  title,
  empty,
  parts,
}: {
  title: string;
  empty: string | null;
  parts: Part[];
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <h3 className="text-small w-36 shrink-0 font-semibold text-ink">
        {title}
      </h3>
      {empty || parts.length === 0 ? (
        <p className={`${text.meta} min-w-0`}>{empty}</p>
      ) : (
        <PartsBar parts={parts} />
      )}
    </div>
  );
}

/**
 * One bar split into parts, 2px apart, each sized by its weight and opening its own hover card. No text inside and no
 * key: each part names itself in its card and to screen readers (Jackson, 27 Nov 2026).
 */
function PartsBar({ parts }: { parts: Part[] }) {
  return (
    <div className="flex h-3 min-w-0 flex-1 gap-0.5 overflow-hidden rounded-[4px]">
      {parts.map((part) => (
        <span
          key={part.id}
          className="flex min-w-1.5"
          style={{ flexGrow: part.weight, flexBasis: 0 }}
        >
          <HoverCard
            width={260}
            className="h-full w-full min-w-0"
            card={part.card}
          >
            <span
              tabIndex={0}
              role="img"
              aria-label={part.label}
              className="block h-full w-full"
              style={{ background: part.color }}
            />
          </HoverCard>
        </span>
      ))}
    </div>
  );
}

/** The hover card for one complaint: its share of bad reviews in large type, the count under it, and owner replies. */
function ComplaintCard({
  group: g,
  color,
  total,
}: {
  group: Group;
  color: string;
  total: number;
}) {
  const replied = g.reviews.filter((r) => r.ownerReplied).length;
  return (
    <div className="text-small figures text-copy">
      <CardTitle color={color}>{g.name}</CardTitle>
      <Headline value={percent(g.count / total)}>
        <span className="block text-ink">
          {g.count} of {total} bad reviews
        </span>
        <span className="block text-muted">
          {replied === 0
            ? "Owner replied to none"
            : `Owner replied to ${replied} of ${g.count}`}
        </span>
      </Headline>
    </div>
  );
}

/**
 * The owner's reply to one bad review, in a hover card on its "Owner replied" tag. Private view only. Reads from before
 * 27 Nov did not keep the text, so the card says how to get it.
 */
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

/** A hover card's title, with a square in the colour of the part it describes. */
function CardTitle({
  color,
  children,
}: {
  color: string;
  children: React.ReactNode;
}) {
  return (
    <p className="flex items-center gap-1.5 font-semibold text-ink">
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-[2px]"
        style={{ background: color }}
      />
      {children}
    </p>
  );
}

/** A hover card's headline: the figure large on the left, two short lines about it on the right. */
function Headline({
  value,
  children,
}: {
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-2 flex items-center gap-3">
      <span className="text-value leading-none font-semibold text-ink">
        {value}
      </span>
      <span className="min-w-0 leading-snug">{children}</span>
    </div>
  );
}

/** The hover card for the rating's change: the recent and all-time ratings, and which way it moved. */
function RatingCard({
  recent,
  allTime,
  label,
}: {
  recent: number;
  allTime: number | null;
  label: string;
}) {
  if (allTime === null) return null;
  const delta = ratingDelta(allTime, recent) ?? 0;
  const by = Math.abs(delta).toFixed(1);
  return (
    <div className="text-small figures space-y-1.5 text-copy">
      <p className="font-semibold text-ink">
        {delta < 0
          ? "Rating dropped"
          : delta > 0
            ? "Rating rose"
            : "Rating held"}
      </p>
      <p>
        {delta === 0
          ? `Their rating in the last ${label} is ${recent.toFixed(1)}★, the same as their all-time rating.`
          : `Their rating in the last ${label} is ${recent.toFixed(1)}★. That is ${by} stars ${delta < 0 ? "below" : "above"} their all-time rating of ${allTime.toFixed(1)}★.`}
      </p>
    </div>
  );
}

/** One fact in the Review stats row: a small label, then the value with a muted note beside it. */
function Fact({
  label,
  note,
  children,
}: {
  label: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <div className="-mt-px -ml-px min-w-0 border-t border-l border-rule px-3 py-2">
      <dt className={text.meta}>{label}</dt>
      <dd className="mt-0.5 flex items-baseline gap-1.5">
        <span className="text-heading font-semibold text-ink">{children}</span>
        <span className={`${text.meta} truncate`}>{note}</span>
      </dd>
    </div>
  );
}

/** Previous or Next. At either end of the list it shows, greyed out, so the pair never shifts. Switches in the browser. */
function StepLink({ href, label }: { href: string | null; label: string }) {
  if (!href)
    return (
      <span
        aria-hidden
        className={`${button.secondarySm} pointer-events-none opacity-40`}
      >
        <span className="btn-label">{label}</span>
      </span>
    );
  return (
    <SoftLink href={href} className={button.secondarySm}>
      <span className="btn-label">{label}</span>
    </SoftLink>
  );
}

/** A draft: its title and the UI base's Copy button on one line, then the text in a white box. */
function Draft({
  title,
  body,
  what,
  notify,
}: {
  title: string;
  body: string;
  what: string;
  notify: (t: string) => void;
}) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className={text.section}>{title}</h3>
        <CopyButton text={body} what={what} onFail={notify} />
      </div>
      <p
        className={`${text.body} rounded-[6px] border border-rule bg-white px-3 py-2.5 whitespace-pre-wrap text-ink`}
      >
        {body}
      </p>
    </div>
  );
}
