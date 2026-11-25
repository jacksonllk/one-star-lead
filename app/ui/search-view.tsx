"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { PullAnswer } from "@/app/api/pull/route";
import { RetryLater, runQueue } from "@/lib/queue";
import type { SearchResult } from "@/lib/search";
import { pendingBusinesses } from "@/lib/stats";
import type { BusinessType } from "@/lib/themes";
import { BusinessView } from "./business-view";
import { PageBar } from "./nav";
import { ResultsView } from "./results-view";
import { text } from "./styles";

export type SearchViewProps = {
  result: SearchResult;
  type: BusinessType;
  nowIso: string;
  defaultPeriod: number;
  reviewsPulled: number;
  sample: boolean;
  minReviews: number;
  maxReviews: number;
  senderName: string;
};

/** Businesses read at once. New Free context.dev accounts allow 2 requests at a time. */
const AT_ONCE = 2;

/**
 * The search with every business read so far. Businesses not read yet are read here, 2 at a time, one request each
 * (app/api/pull), and each one joins the list as it arrives. Leaving for another search stops the queue.
 */
function useLiveResult(initial: SearchResult): SearchResult {
  const router = useRouter();
  const [result, setResult] = useState(initial);
  // A new search, or a fresh copy from the server, replaces the local one.
  const [from, setFrom] = useState(initial);
  if (from !== initial) {
    setFrom(initial);
    setResult(initial);
  }

  useEffect(() => {
    // Businesses with fewer reviews read in seconds, so they go first and the list fills in sooner.
    const pending = pendingBusinesses(initial).sort(
      (a, b) => a.business.reviewCount - b.business.reviewCount,
    );
    if (!pending.length) return;
    let stopped = false;
    void runQueue(
      pending,
      async (kept) => {
        // Wait one tick, so a development double run of this effect stops before it sends anything.
        await new Promise((r) => setTimeout(r, 0));
        if (stopped) return;
        const response = await fetch("/api/pull", {
          method: "POST",
          headers: { "content-type": "application/json" },
          // The server stops a context.dev call at 90 s. This covers a server that never answers.
          signal: AbortSignal.timeout(120_000),
          body: JSON.stringify({
            business: initial.business,
            city: initial.city,
            searchId: initial.id,
            index: kept.index,
          }),
        });
        if (!response.ok)
          throw new Error(
            `Reading business ${kept.index} failed with status ${response.status}`,
          );
        const answer = (await response.json()) as PullAnswer;
        if ("retryAfter" in answer) throw new RetryLater(answer.retryAfter);
        if (stopped) return;
        if ("gone" in answer) {
          // The search expired or ran again: load the saved one.
          stopped = true;
          router.refresh();
          return;
        }
        setResult((r) =>
          "lead" in answer
            ? {
                ...r,
                leads: [
                  ...r.leads.filter((l) => l.index !== kept.index),
                  answer.lead,
                ],
              }
            : { ...r, failed: [...r.failed, kept.index] },
        );
      },
      { concurrency: AT_ONCE },
    ).then((outcomes) => {
      if (stopped) return;
      // A request that never got an answer counts as not read on this page. A reload tries it again.
      const lost = pending
        .filter((_, i) => !outcomes[i].ok)
        .map((k) => k.index);
      if (lost.length)
        setResult((r) => ({ ...r, failed: [...r.failed, ...lost] }));
    });
    return () => {
      stopped = true;
    };
  }, [initial, router]);

  return result;
}

/**
 * One search, as the list or as one business, chosen from the address: /s/{business}/{city} is the list and
 * /s/{business}/{city}/{n} is business n. Both routes render this, so a reload or a shared link opens the right view,
 * and moving between them (SoftLink) happens in the browser without a server request.
 */
export function SearchView(props: SearchViewProps) {
  const result = useLiveResult(props.result);
  const pathname = usePathname();
  const n = pathname.split("/")[4];
  const index = n === undefined || n === "" ? null : Number(n);
  const kept =
    index === null ? undefined : result.kept.find((k) => k.index === index);
  if (kept && result.leads.some((l) => l.index === kept.index)) {
    return (
      <BusinessView
        key={kept.index}
        result={result}
        type={props.type}
        index={kept.index}
        nowIso={props.nowIso}
        defaultPeriod={props.defaultPeriod}
        reviewsPulled={props.reviewsPulled}
        senderName={props.senderName}
      />
    );
  }
  if (kept) {
    const failed = result.failed.includes(kept.index);
    return (
      <>
        <PageBar
          crumbs={[
            {
              label: `${result.business} in ${result.city}`,
              href: pathname.slice(0, pathname.lastIndexOf("/")),
              soft: true,
            },
            { label: kept.business.name },
          ]}
        />
        <div
          className="mx-auto w-full max-w-[1200px] px-(--gutter) pt-3 pb-10"
          aria-busy={!failed}
        >
          <h1 className={`${text.title} truncate`}>{kept.business.name}</h1>
          <p className={`${text.body} mt-3`}>
            {failed
              ? "This business's reviews could not be read. Run the search again to try once more."
              : "Reading this business's reviews…"}
          </p>
          {!failed && <div className="ui-skeleton mt-6 h-72 rounded-[8px]" />}
        </div>
      </>
    );
  }
  return (
    <ResultsView
      result={result}
      type={props.type}
      nowIso={props.nowIso}
      defaultPeriod={props.defaultPeriod}
      reviewsPulled={props.reviewsPulled}
      sample={props.sample}
      minReviews={props.minReviews}
      maxReviews={props.maxReviews}
    />
  );
}
