"use client";

import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { websiteDomain } from "@/lib/filter";
import { ago, percent, shortDate } from "@/lib/format";
import { fillDrafts } from "@/lib/pitch";
import { allowedNames } from "@/lib/names";
import { quotesForTheme } from "@/lib/quotes";
import type { SearchResult } from "@/lib/search";
import {
  leadStats,
  periodLabel,
  praiseOfOthers,
  rankForPeriod,
  STANDS_OUT,
} from "@/lib/stats";
import type { BusinessType } from "@/lib/themes";
import { PeriodSelect } from "./period-select";
import { CopyButton } from "./copy-button";
import {
  FALL,
  PartialMark,
  ratingDelta,
  trendWords,
  useListParams,
} from "./results-view";
import { TrendBadge } from "./trend-badge";
import { PageBar } from "./nav";
import { SoftLink } from "./soft-link";
import { MIX_COLORS, MixBar } from "./review-mix";
import { button, card, chip, link, text } from "./styles";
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
  senderName: string;
};

/**
 * One business, built the way the results page is: the name and where it sits in the list, then the period heading a
 * card of four figures (recent rating and its change, bad reviews, owner replies, latest bad review), then what bad
 * reviews say with a quote under each complaint, how to reach the business, and the pitch.
 */
export function BusinessView({
  result,
  title,
  type,
  index,
  nowIso,
  defaultPeriod,
  reviewsPulled,
  senderName,
}: Props) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const { period, complaint, set, query } = useListParams(defaultPeriod);
  const label = periodLabel(period);
  const lead = result.leads.find((l) => l.index === index)!;
  const stats = useMemo(
    () => leadStats(lead, type, now, period),
    [lead, type, now, period],
  );
  const ranked = useMemo(
    () => rankForPeriod(result.leads, type, now, period, complaint),
    [result, type, now, period, complaint],
  );
  const position = ranked.findIndex((r) => r.lead.index === index);
  const prev = ranked[position - 1]?.lead;
  const next = ranked[position + 1]?.lead;
  const pathname = usePathname();
  const listPath = pathname.slice(0, pathname.lastIndexOf("/"));
  const b = lead.business;
  const total = stats.badWithText.length;
  // Each praise next to the other businesses in the search: the ones that stand out go first.
  const praise = useMemo(() => {
    const others = praiseOfOthers(result.leads, index, now, period);
    return {
      others,
      rows: stats.praise.themes
        .map((t) => {
          const theirs = others.share(t.id);
          const standsOut =
            theirs !== null &&
            t.count >= STANDS_OUT.minCount &&
            t.share - theirs >= STANDS_OUT.points;
          return { ...t, theirs, standsOut };
        })
        .sort(
          (a, b) =>
            Number(b.standsOut) - Number(a.standsOut) || b.count - a.count,
        ),
    };
  }, [result.leads, index, now, period, stats]);
  const allowed = useMemo(
    () => allowedNames([lead.business.name, result.city]),
    [lead, result.city],
  );

  // Every pitch theme at least one bad review mentions, most mentions first. The chosen complaint, when there is one, comes first.
  const options = useMemo(() => {
    const list = stats.themes.themes
      .filter((t) => t.pitch && t.count > 0)
      .map((t) => ({
        count: t.count,
        theme: type.themes.find((p) => p.id === t.id)!,
      }));
    const chosen = list.findIndex((o) => o.theme.id === complaint);
    if (chosen > 0) list.unshift(...list.splice(chosen, 1));
    return list;
  }, [stats, type, complaint]);
  const [picked, setPicked] = useState<string | null>(null);
  const pitch =
    options.find((o) => o.theme.id === picked) ?? options[0] ?? null;
  const drafts =
    pitch && stats.enough
      ? fillDrafts(pitch, total, { recentMonths: period, senderName })
      : null;
  const { toast, notify } = useToast();

  return (
    <>
      <PageBar
        crumbs={[
          {
            label: title,
            href: `${listPath}${query}`,
            soft: true,
          },
          { label: b.name },
        ]}
      />
      <div className="@container mx-auto w-full max-w-[1200px] px-(--gutter) pt-3 pb-10">
        <header className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className={`${text.title} truncate`}>{b.name}</h1>
            <p className={`${text.meta} figures mt-1.5`}>
              Lead {position + 1} of {ranked.length} ·{" "}
              {b.rating !== null && `${b.rating.toFixed(1)}★ all time from `}
              {b.reviewCount.toLocaleString("en-US")} Google reviews
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <StepLink
              href={prev ? `${listPath}/${prev.index}${query}` : null}
              label="Previous"
            />
            <StepLink
              href={next ? `${listPath}/${next.index}${query}` : null}
              label="Next"
            />
          </div>
        </header>

        {/* The period heads the figures it decides, as it heads the table on the results page. */}
        <section
          aria-label="Reviews in the period"
          className={`mt-6 overflow-hidden ${card}`}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule bg-panel px-4 py-2.5">
            <PeriodSelect value={period} onChange={(p) => set({ period: p })} />
            {stats.partial && stats.coverageStart && (
              <span className={`${text.meta} flex items-center gap-1`}>
                <PartialMark /> Only reviews since{" "}
                {shortDate(stats.coverageStart)} were read: this business gets
                more than {reviewsPulled} reviews in {label}.
              </span>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-px bg-rule @3xl:grid-cols-4">
            <Figure
              label="Recent rating"
              note={
                b.rating !== null
                  ? `${b.rating.toFixed(1)}★ all time`
                  : "No all-time rating"
              }
            >
              {stats.rating === null ? (
                <span className="text-muted">No reviews</span>
              ) : (
                <span className="flex items-center gap-2">
                  {stats.rating.toFixed(1)}★
                  <TrendBadge
                    delta={ratingDelta(b.rating, stats.rating)}
                    threshold={-FALL}
                    describe={trendWords(
                      ratingDelta(b.rating, stats.rating),
                      b.rating,
                    )}
                  />
                </span>
              )}
            </Figure>
            <Figure
              label="Bad reviews"
              note={`${percent(stats.badShare)} of ${stats.total} reviews`}
            >
              <span className="flex items-center gap-3">
                {stats.bad}
                <MixBar
                  good={stats.good}
                  neutral={stats.neutral}
                  bad={stats.bad}
                  className="w-16"
                />
              </span>
            </Figure>
            <Figure label="Owner replied" note="to bad reviews">
              {stats.bad === 0 ? (
                <span className="text-muted">–</span>
              ) : (
                <>
                  {stats.ownerReplied}
                  <span className="text-muted"> of {stats.bad}</span>
                </>
              )}
            </Figure>
            <Figure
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
            </Figure>
          </dl>
        </section>

        <div className="mt-5 grid grid-cols-1 gap-5 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @4xl:items-start">
          <div className="grid min-w-0 gap-5">
            <section className={card}>
              <div className="px-5 pt-4 pb-1">
                <h2 className={text.card}>What bad reviews say</h2>
                <p className={`${text.meta} mt-0.5`}>
                  {total === 0
                    ? `No bad reviews with text in the last ${label}.`
                    : `${total} bad ${total === 1 ? "review" : "reviews"} with text, last ${label}.`}
                </p>
              </div>
              {total > 0 && (
                <ul className="px-5 pb-2">
                  {stats.themes.themes
                    .filter((t) => t.count > 0)
                    .map((t) => {
                      const [quote] = quotesForTheme(
                        stats.badWithText,
                        lead.labels,
                        lead.evidence,
                        t.name,
                        allowed,
                        1,
                      );
                      return (
                        <li
                          key={t.id}
                          className="border-b border-rule py-3 last:border-b-0"
                        >
                          <div className="grid grid-cols-[minmax(0,1fr)_minmax(5.5rem,10rem)] items-center gap-4">
                            <span
                              className={`text-body truncate font-semibold ${t.pitch ? "text-ink" : "text-muted"}`}
                            >
                              {t.short}
                            </span>
                            <span className="flex items-center gap-3">
                              <span className="h-1.5 flex-1 rounded-full bg-rule">
                                <span
                                  className="block h-full rounded-full bg-[#c8372d]"
                                  style={{
                                    width: `${Math.round((t.count / total) * 100)}%`,
                                  }}
                                />
                              </span>
                              <span className="figures text-small w-14 shrink-0 text-right whitespace-nowrap text-muted">
                                <b className={text.strong}>{t.count}</b> of{" "}
                                {total}
                              </span>
                            </span>
                          </div>
                          {quote && (
                            <p className={`${text.meta} mt-1 line-clamp-2`}>
                              “{quote}”
                            </p>
                          )}
                        </li>
                      );
                    })}
                </ul>
              )}
            </section>

            <section className={card}>
              <div className="px-5 pt-4 pb-1">
                <h2 className={text.card}>What customers like</h2>
                <p className={`${text.meta} mt-0.5`}>
                  {stats.praise.read === 0
                    ? `No good reviews long enough to read in the last ${label}.`
                    : `${stats.praise.read} good ${stats.praise.read === 1 ? "review" : "reviews"} with 8 or more words, last ${label}.`}
                </p>
              </div>
              {praise.rows.length > 0 && (
                <ul className="px-5 pb-2">
                  {praise.rows.map((t) => (
                    <li
                      key={t.id}
                      className="border-b border-rule py-3 last:border-b-0"
                    >
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(5.5rem,10rem)] items-center gap-4">
                        <span className="min-w-0">
                          <span className="text-body flex items-baseline gap-2 font-semibold text-ink">
                            <span className="truncate">{t.short}</span>
                            {t.standsOut && (
                              <span className="text-small shrink-0 text-[#0f7a57]">
                                Stands out
                              </span>
                            )}
                          </span>
                          {t.theirs !== null && (
                            <span
                              className={`${text.meta} figures block truncate`}
                            >
                              {percent(t.share)} here, {percent(t.theirs)} for
                              the other {praise.others.businesses}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-3">
                          <span className="h-1.5 flex-1 rounded-full bg-rule">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${Math.round(t.share * 100)}%`,
                                background: MIX_COLORS.good,
                              }}
                            />
                          </span>
                          <span className="figures text-small w-14 shrink-0 text-right whitespace-nowrap text-muted">
                            <b className={text.strong}>{t.count}</b> of{" "}
                            {stats.praise.read}
                          </span>
                        </span>
                      </div>
                      {t.quote && (
                        <p className={`${text.meta} mt-1 line-clamp-2`}>
                          “{t.quote}”
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={card}>
              <div className="px-5 py-4">
                <h2 className={text.card}>Contact</h2>
                <dl
                  className={`${text.body} mt-3 grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 gap-y-2`}
                >
                  <dt className="text-muted">Phone</dt>
                  <dd className="figures truncate">
                    {b.phone ? (
                      <a
                        href={`tel:${b.phone.replace(/[^+\d]/g, "")}`}
                        className={link}
                      >
                        {b.phone}
                      </a>
                    ) : (
                      <span className="text-muted">Not listed</span>
                    )}
                  </dd>
                  <dt className="text-muted">Website</dt>
                  <dd className="truncate">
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
                  </dd>
                  {b.address && (
                    <>
                      <dt className="text-muted">Address</dt>
                      <dd className="truncate text-ink">{b.address}</dd>
                    </>
                  )}
                </dl>
              </div>
            </section>
          </div>

          <section className={card}>
            <div
              className={`px-5 py-4 ${drafts && pitch ? "border-b border-rule" : ""}`}
            >
              <h2 className={text.card}>Pitch</h2>
              {!drafts || !pitch ? (
                <p className={`${text.body} mt-1`}>
                  {stats.enough
                    ? "The bad reviews in this period do not point to a complaint a fix could answer, so there is no pitch."
                    : `Fewer than 3 bad reviews in the last ${label}, so there is not enough to write an honest pitch. Try a longer period.`}
                </p>
              ) : (
                <>
                  <p className={`${text.meta} mt-0.5`}>
                    Pick the angle that matches what you sell.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {options.map((o) => (
                      <button
                        key={o.theme.id}
                        type="button"
                        onClick={() => setPicked(o.theme.id)}
                        aria-pressed={o === pitch}
                        className={chip(o === pitch)}
                      >
                        {o.theme.angle}
                        <span className="figures font-normal text-muted">
                          {o.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            {drafts && pitch && (
              <>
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
                  last
                />
              </>
            )}
          </section>
        </div>
        <Toast toast={toast} />
      </div>
    </>
  );
}

/** One figure in the period card: a small label, the value at the readout size, a muted line under it. The 1px gaps over the rule colour draw the dividers. */
function Figure({
  label,
  note,
  children,
}: {
  label: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 bg-white px-4 py-3.5">
      <dt className={text.head}>{label}</dt>
      <dd className="text-value figures mt-1 font-semibold text-ink">
        {children}
      </dd>
      <dd className={`${text.meta} figures mt-0.5 truncate`}>{note}</dd>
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

/** A draft with the UI base's Copy button in its title row. A failed copy says so in a toast. */
function Draft({
  title,
  body,
  what,
  notify,
  last = false,
}: {
  title: string;
  body: string;
  what: string;
  notify: (t: string) => void;
  last?: boolean;
}) {
  return (
    <div className={`px-5 py-4 ${last ? "" : "border-b border-rule"}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className={text.section}>{title}</h3>
        <CopyButton text={body} what={what} onFail={notify} />
      </div>
      <p
        className={`${text.body} mt-2.5 rounded-[6px] border border-rule bg-panel px-4 py-3 whitespace-pre-wrap text-ink`}
      >
        {body}
      </p>
    </div>
  );
}

